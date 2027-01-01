import { describe, expect, it } from "vitest";
import { formatDate, formatDateTime } from "./dates";

// 31 Dec 20:00 UTC is already 1 January in Sri Lanka; the server runs on UTC.
const late = new Date("2026-12-31T20:00:00Z");

describe("dates", () => {
  it("shows the Sri Lanka day, day first", () => expect(formatDate(late)).toBe("1 Jan 2027"));
  it("shows the Sri Lanka time", () => expect(formatDateTime(late)).toBe("1 Jan 2027, 01:30"));
});
