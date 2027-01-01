import { beforeEach, describe, expect, it, vi } from "vitest";
import { signParams } from "@/lib/uploads/cloudinary";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/uploads/stored-size", () => ({ hasOversizedUpload: vi.fn(async () => false) }));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw Object.assign(new Error("NEXT_REDIRECT"), { url });
  }),
}));
vi.mock("@/lib/auth/guards", () => ({ requireRole: vi.fn() }));

const tx = {
  event: { create: vi.fn(), update: vi.fn(), delete: vi.fn(), findUnique: vi.fn() },
  adminAuditLog: { create: vi.fn() },
};
vi.mock("@/lib/db", () => ({
  db: {
    event: { findMany: vi.fn(), findUnique: vi.fn() },
    $transaction: vi.fn((fn: (t: typeof tx) => unknown) => fn(tx)),
  },
}));

const { requireRole } = await import("@/lib/auth/guards");
const { refresh } = await import("next/cache");
const { db } = await import("@/lib/db");
const { hasOversizedUpload } = await import("@/lib/uploads/stored-size");
const actions = await import("./actions");

const SECRET = "abcd";
const admin = { id: "a1", name: "A", email: "admin@x.lk", role: "ADMIN" as const };

function upload(publicId = "acyncravers/events/a1/poster", secret = SECRET) {
  return { publicId, version: 7, format: "jpg", signature: signParams({ public_id: publicId, version: 7 }, secret) };
}

function eventForm(patch: Record<string, unknown> = {}) {
  const fields: Record<string, unknown> = {
    title: "Neon Jungle",
    startsAt: "2026-12-31T21:00",
    endsAt: "",
    venue: "Beach",
    city: "Galle",
    lineup: "DJ One\nDJ Two",
    description: "",
    ticketUrl: "https://tickets.example.lk/nj",
    status: "PUBLISHED",
    poster: [upload()],
    ...patch,
  };
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, typeof v === "string" ? v : JSON.stringify(v));
  return fd;
}

async function redirectsTo(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (e) {
    return (e as { url?: string }).url;
  }
  return undefined;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("CLOUDINARY_CLOUD_NAME", "demo");
  vi.stubEnv("CLOUDINARY_API_KEY", "123");
  vi.stubEnv("CLOUDINARY_API_SECRET", SECRET);
  vi.mocked(requireRole).mockResolvedValue(admin);
  vi.mocked(db.event.findMany).mockResolvedValue([]);
  tx.event.create.mockResolvedValue({ id: "e1" });
});

describe("createEvent", () => {
  it("requires ADMIN, saves Sri Lanka time, de-duplicates the slug, builds the poster URL and audits in the transaction", async () => {
    vi.mocked(db.event.findMany).mockResolvedValue([{ slug: "neon-jungle" }] as never);
    expect(await redirectsTo(actions.createEvent(undefined, eventForm()))).toBe("/admin/events");
    expect(requireRole).toHaveBeenCalledWith(["ADMIN"], "/admin/events/new");
    expect(tx.event.create).toHaveBeenCalledWith({
      data: {
        title: "Neon Jungle",
        slug: "neon-jungle-2",
        startsAt: new Date("2026-12-31T15:30:00Z"),
        endsAt: null,
        venue: "Beach",
        city: "Galle",
        lineup: ["DJ One", "DJ Two"],
        description: null,
        ticketUrl: "https://tickets.example.lk/nj",
        status: "PUBLISHED",
        posterUrl: "https://res.cloudinary.com/demo/image/upload/v7/acyncravers/events/a1/poster.jpg",
      },
    });
    expect(tx.adminAuditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ actorId: "a1", action: "event.create", targetType: "Event", targetId: "e1", note: "Neon Jungle" }),
    });
  });

  it("stops when the role check fails", async () => {
    vi.mocked(requireRole).mockRejectedValue(new Error("forbidden"));
    await expect(actions.createEvent(undefined, eventForm())).rejects.toThrow("forbidden");
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("refuses invalid input without writing", async () => {
    expect(await actions.createEvent(undefined, eventForm({ ticketUrl: "javascript:alert(1)" }))).toEqual({
      error: "Ticket link must be a full web address starting with https://",
    });
    expect(await actions.createEvent(undefined, eventForm({ startsAt: "tomorrow" }))).toEqual({ error: "Start: enter a valid date and time." });
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("refuses a poster that is really larger than 5 MB", async () => {
    vi.mocked(hasOversizedUpload).mockResolvedValueOnce(true);
    expect(await actions.createEvent(undefined, eventForm({ poster: [upload()] }))).toEqual({ error: "Images must be 5 MB or smaller." });
    expect(tx.event.create).not.toHaveBeenCalled();
  });

  it("refuses a poster uploaded by someone else, into another folder, or with a forged signature", async () => {
    for (const poster of [upload("acyncravers/events/other/p"), upload("acyncravers/products/a1/p"), upload(undefined, "wrong")]) {
      expect(await actions.createEvent(undefined, eventForm({ poster: [poster] }))).toEqual({
        error: "An image upload could not be verified. Upload it again.",
      });
    }
    expect(await actions.createEvent(undefined, eventForm({ poster: [{ id: "x" }] }))).toEqual({
      error: "An image could not be found. Reload and try again.",
    });
    expect(tx.event.create).not.toHaveBeenCalled();
  });

  it("works without a poster", async () => {
    expect(await redirectsTo(actions.createEvent(undefined, eventForm({ poster: [] })))).toBe("/admin/events");
    expect(tx.event.create.mock.calls[0][0].data.posterUrl).toBeNull();
  });

  it("maps a slug race to a retry message", async () => {
    tx.event.create.mockRejectedValue(Object.assign(new Error("dup"), { code: "P2002" }));
    expect(await actions.createEvent(undefined, eventForm())).toEqual({
      error: "Another event with this title was saved at the same time. Try again.",
    });
  });
});

describe("updateEvent", () => {
  const withId = (patch: Record<string, unknown> = {}) => {
    const fd = eventForm(patch);
    fd.set("id", "e1");
    return fd;
  };

  it("keeps the existing poster when its id is sent, never changes the slug, and audits", async () => {
    vi.mocked(db.event.findUnique).mockResolvedValue({ id: "e1", posterUrl: "https://old/p.jpg" } as never);
    expect(await redirectsTo(actions.updateEvent(undefined, withId({ poster: [{ id: "e1" }], status: "DRAFT" })))).toBe("/admin/events");
    const data = tx.event.update.mock.calls[0][0].data;
    expect(data).toMatchObject({ posterUrl: "https://old/p.jpg", status: "DRAFT" });
    expect(data).not.toHaveProperty("slug");
    expect(tx.adminAuditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ action: "event.update", targetId: "e1", note: "Neon Jungle (draft)" }),
    });
  });

  it("replaces or removes the poster", async () => {
    vi.mocked(db.event.findUnique).mockResolvedValue({ id: "e1", posterUrl: "https://old/p.jpg" } as never);
    await redirectsTo(actions.updateEvent(undefined, withId()));
    expect(tx.event.update.mock.calls[0][0].data.posterUrl).toContain("/acyncravers/events/a1/poster.jpg");
    await redirectsTo(actions.updateEvent(undefined, withId({ poster: [] })));
    expect(tx.event.update.mock.calls[1][0].data.posterUrl).toBeNull();
  });

  it("can't 'keep' a poster the event doesn't have", async () => {
    vi.mocked(db.event.findUnique).mockResolvedValue({ id: "e1", posterUrl: null } as never);
    expect(await actions.updateEvent(undefined, withId({ poster: [{ id: "e1" }] }))).toEqual({
      error: "An image could not be found. Reload and try again.",
    });
  });

  it("unknown event → error, nothing written", async () => {
    vi.mocked(db.event.findUnique).mockResolvedValue(null);
    expect(await actions.updateEvent(undefined, withId())).toEqual({ error: "Unknown event." });
    expect(await actions.updateEvent(undefined, eventForm())).toEqual({ error: "Unknown event." });
    expect(tx.event.update).not.toHaveBeenCalled();
  });
});

describe("deleteEvent", () => {
  const idForm = (id = "e1") => {
    const fd = new FormData();
    fd.set("id", id);
    return fd;
  };

  it("deletes and audits with the title, then refreshes", async () => {
    tx.event.findUnique.mockResolvedValue({ id: "e1", title: "Neon Jungle" });
    expect(await actions.deleteEvent(undefined, idForm())).toEqual({ ok: true });
    expect(requireRole).toHaveBeenCalledWith(["ADMIN"], "/admin/events");
    expect(tx.event.delete).toHaveBeenCalledWith({ where: { id: "e1" } });
    expect(tx.adminAuditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ action: "event.delete", targetType: "Event", targetId: "e1", note: "Neon Jungle" }),
    });
    expect(refresh).toHaveBeenCalled();
  });

  it("an already-deleted event → error, no audit", async () => {
    tx.event.findUnique.mockResolvedValue(null);
    expect(await actions.deleteEvent(undefined, idForm())).toEqual({ error: "This event was already deleted." });
    expect(tx.adminAuditLog.create).not.toHaveBeenCalled();
  });
});
