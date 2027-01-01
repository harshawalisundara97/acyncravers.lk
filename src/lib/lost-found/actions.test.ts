import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/uploads/stored-size", () => ({ hasOversizedUpload: vi.fn(async () => false) }));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));
vi.mock("next/server", () => ({ after: vi.fn((fn: () => unknown) => fn()) }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw Object.assign(new Error("NEXT_REDIRECT"), { url });
  }),
}));
vi.mock("@/lib/auth/guards", () => ({ requireUser: vi.fn() }));
vi.mock("@/lib/notifications/notify", () => ({ notifyLostFound: vi.fn() }));

const tx = {
  $queryRaw: vi.fn(),
  lostFoundPost: { findUnique: vi.fn(), update: vi.fn() },
  lostFoundReply: { findUnique: vi.fn(), create: vi.fn(), update: vi.fn(), updateMany: vi.fn(), count: vi.fn() },
};
vi.mock("@/lib/db", () => ({
  db: {
    event: { findFirst: vi.fn() },
    lostFoundPost: { count: vi.fn(), create: vi.fn(), findFirst: vi.fn() },
    lostFoundReply: { count: vi.fn(), findFirst: vi.fn() },
    $transaction: vi.fn((fn: (t: typeof tx) => unknown) => fn(tx)),
  },
}));

const { requireUser } = await import("@/lib/auth/guards");
const { notifyLostFound } = await import("@/lib/notifications/notify");
const { db } = await import("@/lib/db");
const { hasOversizedUpload } = await import("@/lib/uploads/stored-size");
const { signParams } = await import("@/lib/uploads/cloudinary");
const actions = await import("./actions");

const me = { id: "me", name: "Nimal", email: "n@x.lk", role: "CUSTOMER" as const };

function form(fields: Record<string, string>) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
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
/** A genuine-looking upload result for a folder (signed with the test secret). */
function upload(folder: string, userId = "me") {
  const publicId = `acyncravers/${folder}/${userId}/pic`;
  return JSON.stringify([{ publicId, version: 5, format: "jpg", signature: signParams({ public_id: publicId, version: 5 }, "secret") }]);
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-24T06:30:00Z"));
  vi.stubEnv("CLOUDINARY_CLOUD_NAME", "demo");
  vi.stubEnv("CLOUDINARY_API_KEY", "key");
  vi.stubEnv("CLOUDINARY_API_SECRET", "secret");
  vi.mocked(requireUser).mockResolvedValue(me);
});

describe("createPost", () => {
  const post = (patch: Record<string, string> = {}) =>
    form({
      kind: "LOST",
      category: "PHONE",
      title: "Black iPhone 15",
      description: "Clear case with a sticker",
      eventId: "e1",
      eventName: "",
      happenedOn: "2026-12-20",
      spot: "Near the main stage",
      contactPhone: "0771234567",
      proofDetail: "lock screen is my dog",
      ...patch,
    });

  beforeEach(() => {
    vi.mocked(db.event.findFirst).mockResolvedValue({ id: "e1", title: "Neon Jungle" } as never);
    vi.mocked(db.lostFoundPost.count).mockResolvedValue(0);
    vi.mocked(db.lostFoundPost.create).mockResolvedValue({ id: "p1" } as never);
  });

  it("saves the post with the event's name and opens it", async () => {
    expect(await redirectsTo(actions.createPost(undefined, post({ photo: upload("lost-found") })))).toBe("/lost-found/p1");
    expect(vi.mocked(db.lostFoundPost.create).mock.calls[0][0].data).toMatchObject({
      userId: "me",
      kind: "LOST",
      eventId: "e1",
      eventName: "Neon Jungle",
      contactPhone: "+94771234567",
      proofDetail: "lock screen is my dog",
      photoUrl: "https://res.cloudinary.com/demo/image/upload/v5/acyncravers/lost-found/me/pic.jpg",
    });
    expect(vi.mocked(db.event.findFirst).mock.calls[0][0]!.where).toEqual({ status: "PUBLISHED", id: "e1", startsAt: { lte: new Date("2026-12-24T06:30:00Z") } });
  });

  it("takes a typed event name without a listed event", async () => {
    await redirectsTo(actions.createPost(undefined, post({ eventId: "", eventName: "Beach party" })));
    expect(vi.mocked(db.lostFoundPost.create).mock.calls[0][0].data).toMatchObject({ eventId: null, eventName: "Beach party" });
    expect(db.event.findFirst).not.toHaveBeenCalled();
  });

  it("signs people in first and brings them back to the right form", async () => {
    await redirectsTo(actions.createPost(undefined, post({ kind: "FOUND" })));
    expect(requireUser).toHaveBeenCalledWith("/lost-found/new?kind=found");
  });

  it("refuses an unlisted event, a future date, the cap and someone else's photo", async () => {
    vi.mocked(db.event.findFirst).mockResolvedValueOnce(null);
    expect((await actions.createPost(undefined, post()))?.error).toMatch(/event/i);
    expect((await actions.createPost(undefined, post({ happenedOn: "2026-12-25" })))?.error).toMatch(/future/);
    expect((await actions.createPost(undefined, post({ photo: upload("lost-found", "other") })))?.error).toMatch(/could not be verified/);
    expect((await actions.createPost(undefined, post({ photo: upload("products") })))?.error).toMatch(/could not be verified/);
    vi.mocked(db.lostFoundPost.count).mockResolvedValue(5);
    expect((await actions.createPost(undefined, post()))?.error).toMatch(/5 open posts/);
    expect(vi.mocked(db.lostFoundPost.count).mock.calls.at(-1)![0]!.where).toEqual({ userId: "me", status: { in: ["OPEN", "MATCHED"] } });
    expect(db.lostFoundPost.create).not.toHaveBeenCalled();
  });
});

describe("replyToPost", () => {
  const reply = (patch: Record<string, string> = {}) => form({ postId: "p1", message: "Found it near the main bar", contactPhone: "0772222222", ...patch });
  const open = (over: object = {}) => ({ userId: "poster", kind: "LOST", status: "OPEN", hiddenAt: null, ...over });

  beforeEach(() => {
    vi.mocked(db.lostFoundPost.findFirst).mockResolvedValue({ id: "p1", userId: "poster" } as never);
    vi.mocked(db.lostFoundReply.count).mockResolvedValue(0);
    tx.lostFoundPost.findUnique.mockResolvedValue(open());
    tx.lostFoundReply.create.mockResolvedValue({ id: "r1" });
  });

  it("starts with the owner on a lost post and with the finder on a found post", async () => {
    expect(await actions.replyToPost(undefined, reply({ photo: upload("lost-found-replies") }))).toEqual({ ok: true });
    expect(tx.lostFoundReply.create.mock.calls[0][0].data).toEqual({
      postId: "p1",
      userId: "me",
      message: "Found it near the main bar",
      contactPhone: "+94772222222",
      photoRef: "acyncravers/lost-found-replies/me/pic.jpg",
      status: "OWNER_CHECK",
    });
    expect(notifyLostFound).toHaveBeenCalledWith("r1", "received");
    tx.lostFoundPost.findUnique.mockResolvedValue(open({ kind: "FOUND" }));
    await actions.replyToPost(undefined, reply());
    expect(tx.lostFoundReply.create.mock.calls[1][0].data).toMatchObject({ status: "FINDER_CHECK", photoRef: null });
  });

  it("locks the post before reading its state", async () => {
    await actions.replyToPost(undefined, reply());
    expect(tx.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(tx.lostFoundPost.findUnique.mock.invocationCallOrder[0]);
  });

  it("refuses a photo that is really larger than 5 MB", async () => {
    vi.mocked(hasOversizedUpload).mockResolvedValueOnce(true);
    expect((await actions.replyToPost(undefined, reply({ photo: upload("lost-found-replies") })))?.error).toBe("Images must be 5 MB or smaller.");
    expect(tx.lostFoundReply.create).not.toHaveBeenCalled();
  });

  it("refuses your own post, a public-folder photo, the cap and a second reply", async () => {
    vi.mocked(db.lostFoundPost.findFirst).mockResolvedValueOnce({ id: "p1", userId: "me" } as never);
    expect((await actions.replyToPost(undefined, reply()))?.error).toMatch(/your own post/);
    expect((await actions.replyToPost(undefined, reply({ photo: upload("lost-found") })))?.error).toMatch(/could not be verified/);
    vi.mocked(db.lostFoundReply.count).mockResolvedValueOnce(10);
    expect((await actions.replyToPost(undefined, reply()))?.error).toMatch(/10 replies/);
    expect(tx.lostFoundReply.create).not.toHaveBeenCalled();
    tx.lostFoundReply.create.mockRejectedValueOnce(Object.assign(new Error("dup"), { code: "P2002" }));
    expect((await actions.replyToPost(undefined, reply()))?.error).toMatch(/already replied/);
    expect(notifyLostFound).not.toHaveBeenCalled();
  });

  it.each([
    [{ status: "MATCHED" }, /already matched/],
    [{ status: "CLOSED" }, /closed/],
    [{ status: "RETURNED" }, /closed/],
    [{ hiddenAt: new Date() }, /isn't available/],
  ])("refuses a post that is %o", async (over, message) => {
    tx.lostFoundPost.findUnique.mockResolvedValue(open(over));
    expect((await actions.replyToPost(undefined, reply()))?.error).toMatch(message);
    expect(tx.lostFoundReply.create).not.toHaveBeenCalled();
  });

  it("refuses an unknown post", async () => {
    vi.mocked(db.lostFoundPost.findFirst).mockResolvedValueOnce(null);
    expect((await actions.replyToPost(undefined, reply()))?.error).toMatch(/isn't available/);
  });
});

describe("answerReply", () => {
  const row = (status: string, { kind = "LOST", poster = "me", replier = "other", post = {} }: { kind?: string; poster?: string; replier?: string; post?: object } = {}) => ({
    userId: replier,
    status,
    post: { id: "p1", userId: poster, kind, status: "OPEN", hiddenAt: null, ...post },
  });
  const answer = (value: "yes" | "no") => actions.answerReply(undefined, form({ id: "r1", answer: value }));

  beforeEach(() => vi.mocked(db.lostFoundReply.findFirst).mockResolvedValue({ id: "r1", postId: "p1" } as never));

  it("only finds replies the signed-in person is part of", async () => {
    vi.mocked(db.lostFoundReply.findFirst).mockResolvedValueOnce(null);
    expect((await answer("yes"))?.error).toBe("Unknown reply.");
    expect(vi.mocked(db.lostFoundReply.findFirst).mock.calls[0][0]!.where).toEqual({ id: "r1", OR: [{ userId: "me" }, { post: { userId: "me" } }] });
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("lost post: the owner's yes passes it to the finder without matching yet", async () => {
    tx.lostFoundReply.findUnique.mockResolvedValue(row("OWNER_CHECK"));
    expect(await answer("yes")).toEqual({ ok: true });
    expect(tx.lostFoundReply.update).toHaveBeenCalledWith({ where: { id: "r1" }, data: { status: "FINDER_CHECK" } });
    expect(tx.lostFoundPost.update).not.toHaveBeenCalled();
    expect(notifyLostFound).toHaveBeenCalledWith("r1", "claimed", undefined);
  });

  it.each([
    ["the finder who replied to a lost post", { poster: "other", replier: "me" }],
    ["the finder who posted a found item", { kind: "FOUND" }],
  ])("a yes from %s matches the reply and the post", async (_who, sides) => {
    tx.lostFoundReply.findUnique.mockResolvedValue(row("FINDER_CHECK", sides));
    expect(await answer("yes")).toEqual({ ok: true });
    expect(tx.lostFoundReply.update).toHaveBeenCalledWith({ where: { id: "r1" }, data: { status: "MATCHED" } });
    expect(tx.lostFoundPost.update).toHaveBeenCalledWith({ where: { id: "p1" }, data: { status: "MATCHED" } });
    expect(notifyLostFound).toHaveBeenCalledWith("r1", "matched", undefined);
  });

  it("a no is final and tells the other side", async () => {
    tx.lostFoundReply.findUnique.mockResolvedValue(row("OWNER_CHECK"));
    await answer("no");
    expect(tx.lostFoundReply.update).toHaveBeenCalledWith({ where: { id: "r1" }, data: { status: "DECLINED" } });
    expect(notifyLostFound).toHaveBeenCalledWith("r1", "declined", "replier");
    tx.lostFoundReply.findUnique.mockResolvedValue(row("FINDER_CHECK", { poster: "other", replier: "me" }));
    await answer("no");
    expect(notifyLostFound).toHaveBeenLastCalledWith("r1", "declined", "poster");
  });

  it.each([
    ["the finder can't answer for the owner", row("OWNER_CHECK", { poster: "other", replier: "me" })],
    ["the owner can't confirm the match", row("FINDER_CHECK")],
    ["a claimant can't approve their own claim", row("FINDER_CHECK", { kind: "FOUND", poster: "other", replier: "me" })],
    ["a declined reply stays declined", row("DECLINED")],
  ])("%s", async (_name, state) => {
    tx.lostFoundReply.findUnique.mockResolvedValue(state);
    expect((await answer("yes"))?.error).toMatch(/just updated/);
    expect(tx.lostFoundReply.update).not.toHaveBeenCalled();
    expect(notifyLostFound).not.toHaveBeenCalled();
  });

  it.each([
    [{ status: "MATCHED" }, /already matched/],
    [{ status: "CLOSED" }, /closed/],
    [{ hiddenAt: new Date() }, /isn't available/],
  ])("refuses any answer when the post is %o", async (post, message) => {
    tx.lostFoundReply.findUnique.mockResolvedValue(row("OWNER_CHECK", { post }));
    expect((await answer("yes"))?.error).toMatch(message);
    expect(tx.lostFoundReply.update).not.toHaveBeenCalled();
  });
});

describe("finishPost", () => {
  const finish = (outcome: string) => actions.finishPost(undefined, form({ id: "p1", outcome }));
  beforeEach(() => {
    vi.mocked(db.lostFoundPost.findFirst).mockResolvedValue({ id: "p1" } as never);
    tx.lostFoundPost.findUnique.mockResolvedValue({ status: "MATCHED" });
  });

  it.each([
    ["returned", "RETURNED", ["OWNER_CHECK", "FINDER_CHECK"]],
    ["close", "CLOSED", ["OWNER_CHECK", "FINDER_CHECK", "MATCHED"]],
    ["reopen", "OPEN", ["MATCHED"]],
  ])("%s → post %s, closes the right replies", async (outcome, status, closes) => {
    expect(await finish(outcome)).toEqual({ ok: true });
    expect(tx.lostFoundPost.update).toHaveBeenCalledWith({ where: { id: "p1" }, data: { status } });
    expect(tx.lostFoundReply.updateMany).toHaveBeenCalledWith({ where: { postId: "p1", status: { in: closes } }, data: { status: "CLOSED" } });
  });

  it("belongs to the poster and needs a match for returned / reopen", async () => {
    tx.lostFoundPost.findUnique.mockResolvedValue({ status: "OPEN" });
    expect((await finish("returned"))?.error).toMatch(/just updated/);
    expect((await finish("reopen"))?.error).toMatch(/just updated/);
    expect(await finish("close")).toEqual({ ok: true });
    tx.lostFoundPost.findUnique.mockResolvedValue({ status: "CLOSED" });
    expect((await finish("close"))?.error).toMatch(/just updated/);
    vi.mocked(db.lostFoundPost.findFirst).mockResolvedValue(null);
    expect((await finish("close"))?.error).toBe("Unknown post.");
    expect(vi.mocked(db.lostFoundPost.findFirst).mock.calls[0][0]!.where).toEqual({ id: "p1", userId: "me" });
  });
});

describe("updateProof", () => {
  const update = (proofDetail = "crack on the bottom left") => actions.updateProof(undefined, form({ id: "p1", proofDetail }));
  beforeEach(() => {
    vi.mocked(db.lostFoundPost.findFirst).mockResolvedValue({ id: "p1" } as never);
    tx.lostFoundPost.findUnique.mockResolvedValue({ status: "OPEN" });
    tx.lostFoundReply.count.mockResolvedValue(0);
  });

  it("changes the proof only while nobody has replied", async () => {
    expect(await update()).toEqual({ ok: true });
    expect(tx.lostFoundPost.update).toHaveBeenCalledWith({ where: { id: "p1" }, data: { proofDetail: "crack on the bottom left" } });
    tx.lostFoundReply.count.mockResolvedValue(1);
    expect((await update())?.error).toMatch(/already replied/);
    expect(tx.lostFoundPost.update).toHaveBeenCalledTimes(1);
  });

  it("is for the poster of a lost post", async () => {
    vi.mocked(db.lostFoundPost.findFirst).mockResolvedValue(null);
    expect((await update())?.error).toBe("Unknown post.");
    expect(vi.mocked(db.lostFoundPost.findFirst).mock.calls[0][0]!.where).toEqual({ id: "p1", userId: "me", kind: "LOST" });
  });
});
