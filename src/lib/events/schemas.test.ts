import { describe, expect, it } from "vitest";
import { eventSchema } from "./schemas";

const valid = {
  title: "Neon Jungle",
  startsAt: "2026-12-31T21:00",
  endsAt: "2027-01-01T04:00",
  venue: "Mount Lavinia Beach",
  city: "",
  lineup: "DJ One\nDJ Two",
  description: "",
  ticketUrl: "https://tickets.example.lk/nj",
  status: "PUBLISHED",
  poster: [],
};

const issue = (patch: Record<string, unknown>) => {
  const r = eventSchema.safeParse({ ...valid, ...patch });
  return r.success ? null : r.error.issues[0]?.message;
};

describe("eventSchema", () => {
  it("parses times as Sri Lanka time and blanks as null", () => {
    const r = eventSchema.parse(valid);
    expect(r.startsAt.toISOString()).toBe("2026-12-31T15:30:00.000Z");
    expect(r.endsAt?.toISOString()).toBe("2026-12-31T22:30:00.000Z");
    expect(r.city).toBeNull();
    expect(r.description).toBeNull();
    expect(r.lineup).toEqual(["DJ One", "DJ Two"]);
    expect(eventSchema.parse({ ...valid, endsAt: "", ticketUrl: "  ", lineup: undefined })).toMatchObject({ endsAt: null, ticketUrl: null, lineup: [] });
  });

  it("refuses bad input", () => {
    expect(issue({ title: "x" })).toBe("Title is required.");
    expect(issue({ startsAt: "" })).toBe("Start: enter a valid date and time.");
    expect(issue({ startsAt: undefined })).toBe("Start is required.");
    expect(issue({ endsAt: "2026-12-31T20:00" })).toBe("The end must be after the start.");
    expect(issue({ endsAt: "2026-12-31T21:00" })).toBe("The end must be after the start.");
    expect(issue({ venue: "" })).toBe("Venue is required.");
    expect(issue({ ticketUrl: "javascript:alert(1)" })).toMatch(/https:\/\//);
    expect(issue({ ticketUrl: `https://x.lk/${"a".repeat(500)}` })).toMatch(/500 characters/);
    expect(issue({ lineup: Array.from({ length: 31 }, (_, i) => `Act ${i}`).join("\n") })).toMatch(/at most 30/);
    expect(issue({ lineup: "a".repeat(81) })).toMatch(/80 characters/);
    expect(issue({ status: "ARCHIVED" })).toBe("Choose draft or published.");
    expect(issue({ poster: [{ id: "a" }, { id: "b" }] })).toBe("Add one poster image.");
  });
});
