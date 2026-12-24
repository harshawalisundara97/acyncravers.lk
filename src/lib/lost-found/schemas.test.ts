import { describe, expect, it } from "vitest";
import { answerSchema, finishSchema, lostFoundPostSchema, lostFoundReplySchema, proofSchema } from "./schemas";

const lost = {
  kind: "LOST",
  category: "PHONE",
  title: "Black iPhone 15",
  description: "Clear case with a sticker on the back.",
  eventId: "e1",
  eventName: "",
  happenedOn: "2026-12-20",
  spot: "",
  contactPhone: "077 123 4567",
  proofDetail: "lock screen is my dog",
  photo: [],
};
const error = (input: object) => {
  const parsed = lostFoundPostSchema.safeParse({ ...lost, ...input });
  return parsed.success ? null : parsed.error.issues[0].message;
};

describe("lostFoundPostSchema", () => {
  it("normalises a lost post", () => {
    expect(lostFoundPostSchema.parse(lost)).toEqual({
      ...lost,
      eventName: null,
      spot: null,
      contactPhone: "+94771234567",
      happenedOn: new Date("2026-12-20T00:00:00Z"),
    });
  });

  it("needs a private proof detail on lost posts and drops it on found posts", () => {
    expect(error({ proofDetail: "" })).toMatch(/private/i);
    expect(error({ proofDetail: "dog" })).toMatch(/private/i);
    expect(lostFoundPostSchema.parse({ ...lost, kind: "FOUND", proofDetail: "typed anyway" }).proofDetail).toBeNull();
    expect(lostFoundPostSchema.parse({ ...lost, kind: "FOUND", proofDetail: undefined }).proofDetail).toBeNull();
  });

  it("needs a listed event or a typed name", () => {
    expect(error({ eventId: "", eventName: " " })).toMatch(/event/i);
    expect(lostFoundPostSchema.parse({ ...lost, eventId: "", eventName: "Beach party" })).toMatchObject({ eventId: null, eventName: "Beach party" });
  });

  it.each(["title", "description", "eventName", "spot"])("refuses a mobile number in the public %s", (field) => {
    expect(error({ [field]: "call me 077 123 4567" })).toMatch(/number/i);
  });

  it("checks kind, item type, lengths, date and phone", () => {
    expect(error({ kind: "STOLEN" })).toBeTruthy();
    expect(error({ category: "" })).toMatch(/item/i);
    expect(error({ title: "ab" })).toMatch(/title/i);
    expect(error({ description: "hi" })).toMatch(/describe/i);
    expect(error({ happenedOn: "2026-02-31" })).toMatch(/date/i);
    expect(error({ contactPhone: "0112345678" })).toMatch(/mobile/i);
  });

  it("takes at most one photo", () => {
    const photo = { publicId: "p", version: 1, format: "jpg", signature: "a".repeat(40) };
    expect(error({ photo: [photo] })).toBeNull();
    expect(error({ photo: [photo, photo] })).toMatch(/one photo/i);
  });
});

describe("lostFoundReplySchema", () => {
  const reply = { postId: "p1", message: "Found it near the main bar", contactPhone: "0771234567", photo: [] };
  it("needs real details and a mobile number", () => {
    expect(lostFoundReplySchema.parse(reply).contactPhone).toBe("+94771234567");
    expect(lostFoundReplySchema.safeParse({ ...reply, message: "mine" }).success).toBe(false);
    expect(lostFoundReplySchema.safeParse({ ...reply, contactPhone: "123" }).success).toBe(false);
  });
});

describe("small forms", () => {
  it("accept only known answers", () => {
    expect(answerSchema.safeParse({ id: "r1", answer: "yes" }).success).toBe(true);
    expect(answerSchema.safeParse({ id: "r1", answer: "maybe" }).success).toBe(false);
    expect(finishSchema.safeParse({ id: "p1", outcome: "reopen" }).success).toBe(true);
    expect(finishSchema.safeParse({ id: "p1", outcome: "delete" }).success).toBe(false);
    expect(proofSchema.safeParse({ id: "p1", proofDetail: "dog" }).success).toBe(false);
  });
});
