import { describe, expect, it } from "vitest";
import {
  eventPlace,
  eventSlugBase,
  formatEventWhen,
  hasEnded,
  isTicketUrl,
  parseLineup,
  parseSriLankaDateTime,
  pastEventWhere,
  toSriLankaInput,
  upcomingEventWhere,
  visibleEventWhere,
} from "./rules";

const now = new Date("2026-11-28T10:00:00Z");

describe("parseSriLankaDateTime / toSriLankaInput", () => {
  it("reads datetime-local values as +05:30", () => {
    expect(parseSriLankaDateTime("2026-12-31T21:00")?.toISOString()).toBe("2026-12-31T15:30:00.000Z");
    expect(parseSriLankaDateTime(" 2026-01-01T00:15 ")?.toISOString()).toBe("2025-12-31T18:45:00.000Z");
  });

  it("refuses malformed or rolled-over dates", () => {
    for (const bad of ["", "2026-12-31", "2026-12-31 21:00", "2026-02-31T10:00", "2026-13-01T10:00", "2026-12-01T24:00", "x"]) {
      expect(parseSriLankaDateTime(bad)).toBeNull();
    }
  });

  it("round-trips for the edit form", () => {
    expect(toSriLankaInput(new Date("2026-12-31T15:30:00Z"))).toBe("2026-12-31T21:00");
    expect(toSriLankaInput(parseSriLankaDateTime("2027-03-05T06:45")!)).toBe("2027-03-05T06:45");
  });
});

describe("parseLineup", () => {
  it("one name per line or comma, trimmed, blanks and case-insensitive repeats dropped", () => {
    expect(parseLineup(" DJ One \n\nDJ  Two, Three\ndj one\n")).toEqual(["DJ One", "DJ Two", "Three"]);
    expect(parseLineup("")).toEqual([]);
  });
});

describe("isTicketUrl", () => {
  it("accepts absolute http(s) only", () => {
    expect(isTicketUrl("https://tickets.example.lk/x?y=1")).toBe(true);
    expect(isTicketUrl("http://example.lk")).toBe(true);
    for (const bad of ["javascript:alert(1)", "mailto:a@b.lk", "/events", "example.lk", "ftp://example.lk", "data:text/html,hi"]) {
      expect(isTicketUrl(bad)).toBe(false);
    }
  });
});

describe("hasEnded and the public where clauses", () => {
  it("uses the end, or the start when there is no end", () => {
    expect(hasEnded({ startsAt: new Date("2026-11-27T10:00:00Z"), endsAt: null }, now)).toBe(true);
    expect(hasEnded({ startsAt: new Date("2026-11-27T10:00:00Z"), endsAt: new Date("2026-11-29T10:00:00Z") }, now)).toBe(false);
    expect(hasEnded({ startsAt: new Date("2026-11-29T10:00:00Z"), endsAt: null }, now)).toBe(false);
  });

  it("only PUBLISHED events are public; upcoming and past split on the same rule", () => {
    expect(visibleEventWhere()).toEqual({ status: "PUBLISHED" });
    expect(upcomingEventWhere(now)).toEqual({
      status: "PUBLISHED",
      OR: [{ endsAt: { gte: now } }, { endsAt: null, startsAt: { gte: now } }],
    });
    expect(pastEventWhere(now)).toEqual({
      status: "PUBLISHED",
      OR: [{ endsAt: { lt: now } }, { endsAt: null, startsAt: { lt: now } }],
    });
  });
});

describe("formatting", () => {
  const start = new Date("2026-12-31T15:30:00Z"); // 21:00 in Colombo
  it("shows Sri Lanka time, adding the end time or end date", () => {
    expect(formatEventWhen({ startsAt: start, endsAt: null })).toBe("Thu, 31 Dec 2026 · 21:00");
    expect(formatEventWhen({ startsAt: start, endsAt: new Date("2026-12-31T22:30:00Z") })).toBe("Thu, 31 Dec 2026 · 21:00 – 04:00");
    expect(formatEventWhen({ startsAt: start, endsAt: new Date("2027-01-02T16:30:00Z") })).toBe(
      "Thu, 31 Dec 2026 · 21:00 – Sat, 2 Jan 2027 · 22:00",
    );
  });

  it("place and slug", () => {
    expect(eventPlace({ venue: "Beach", city: "Galle" })).toBe("Beach, Galle");
    expect(eventPlace({ venue: "Beach", city: null })).toBe("Beach");
    expect(eventSlugBase("Neon Jungle NYE 2026!")).toBe("neon-jungle-nye-2026");
    expect(eventSlugBase("සාදය")).toBe("event");
  });
});
