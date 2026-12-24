import { describe, expect, it } from "vitest";
import {
  canViewPost,
  containsMobile,
  firstReplyStatus,
  happenedProblem,
  listedPostWhere,
  myTurnWhere,
  pageCount,
  parsePostFilters,
  postListWhere,
  postsHref,
  publicName,
  replyStatusText,
  replyView,
  whoIsFinder,
  whoseTurn,
} from "./rules";

const now = new Date("2026-12-24T06:30:00Z");

describe("containsMobile", () => {
  it.each([
    "call 0771234567",
    "077 123 4567",
    "077-1234567",
    "+94 77 123 4567",
    "+94771234567 thanks",
    "0094 77 123 4567",
    "94771234567",
    "(077) 123 4567",
    "0 7 7 1 2 3 4 5 6 7",
  ])("finds a number in %j", (text) => {
    expect(containsMobile(text)).toBe(true);
  });

  it.each(["iPhone 15, black case", "IMEI 356938035643809", "lost on 2026-12-20 around 23:30", "serial 10771234567890", "gate 07, row 71", ""])(
    "leaves %j alone",
    (text) => {
      expect(containsMobile(text)).toBe(false);
    },
  );
});

describe("turns", () => {
  it("lost post: the owner (poster) checks first, then the finder (replier)", () => {
    expect(firstReplyStatus("LOST")).toBe("OWNER_CHECK");
    expect(whoseTurn("LOST", "OWNER_CHECK")).toBe("poster");
    expect(whoseTurn("LOST", "FINDER_CHECK")).toBe("replier");
  });

  it("found post: the finder is the poster and decides straight away", () => {
    expect(firstReplyStatus("FOUND")).toBe("FINDER_CHECK");
    expect(whoseTurn("FOUND", "FINDER_CHECK")).toBe("poster");
  });

  it.each(["MATCHED", "DECLINED", "CLOSED"] as const)("nobody's turn once %s", (status) => {
    expect(whoseTurn("LOST", status)).toBeNull();
    expect(whoseTurn("FOUND", status)).toBeNull();
  });
});

describe("canViewPost", () => {
  const post = (over: object = {}) => ({ userId: "owner", status: "OPEN" as const, hiddenAt: null, ...over });

  it("shows open and matched posts to everyone", () => {
    expect(canViewPost(post(), null, false)).toBe(true);
    expect(canViewPost(post({ status: "MATCHED" }), null, false)).toBe(true);
  });

  it.each(["RETURNED", "CLOSED"] as const)("shows a %s post only to the poster and people who replied", (status) => {
    expect(canViewPost(post({ status }), null, false)).toBe(false);
    expect(canViewPost(post({ status }), "stranger", false)).toBe(false);
    expect(canViewPost(post({ status }), "finder", true)).toBe(true);
    expect(canViewPost(post({ status }), "owner", false)).toBe(true);
  });

  it("shows a hidden post only to its poster", () => {
    expect(canViewPost(post({ hiddenAt: now }), "finder", true)).toBe(false);
    expect(canViewPost(post({ hiddenAt: now }), "owner", false)).toBe(true);
  });
});

describe("replyView", () => {
  const post = (over: object = {}) => ({
    userId: "poster",
    kind: "LOST" as const,
    status: "OPEN" as const,
    hiddenAt: null,
    contactPhone: "+94771111111",
    proofDetail: "lock screen is my dog",
    user: { name: "Nimal Perera" },
    ...over,
  });
  const reply = (over: object = {}) => ({
    id: "r1",
    userId: "replier",
    status: "OWNER_CHECK" as const,
    message: "Found near the bar",
    contactPhone: "+94772222222",
    createdAt: now,
    user: { name: "Kasun Silva" },
    ...over,
  });

  it("gives strangers and signed-out visitors nothing", () => {
    expect(replyView(post(), reply(), "stranger")).toBeNull();
    expect(replyView(post(), reply(), null)).toBeNull();
  });

  it("shows each side the other's first name only", () => {
    expect(replyView(post(), reply(), "poster")).toMatchObject({ side: "poster", otherName: "Kasun", myTurn: true });
    expect(replyView(post(), reply(), "replier")).toMatchObject({ side: "replier", otherName: "Nimal", myTurn: false });
  });

  it("keeps the proof from the finder until the owner says it's theirs", () => {
    expect(replyView(post(), reply(), "replier")!.proof).toBeNull();
    expect(replyView(post(), reply({ status: "FINDER_CHECK" }), "replier")).toMatchObject({ proof: "lock screen is my dog", myTurn: true, phone: null });
    expect(replyView(post(), reply({ status: "DECLINED" }), "replier")!.proof).toBeNull();
    expect(replyView(post({ status: "CLOSED" }), reply({ status: "CLOSED" }), "replier")!.proof).toBeNull();
  });

  it("shows numbers only to the matched pair while the post is matched", () => {
    for (const status of ["OWNER_CHECK", "FINDER_CHECK", "DECLINED", "CLOSED"] as const) {
      expect(replyView(post({ status: "MATCHED" }), reply({ status }), "poster")!.phone).toBeNull();
      expect(replyView(post({ status: "MATCHED" }), reply({ status }), "replier")!.phone).toBeNull();
    }
    const matched = reply({ status: "MATCHED" });
    expect(replyView(post({ status: "MATCHED" }), matched, "poster")!.phone).toBe("+94772222222");
    expect(replyView(post({ status: "MATCHED" }), matched, "replier")!.phone).toBe("+94771111111");
    expect(replyView(post({ status: "MATCHED" }), matched, "stranger")).toBeNull();
    expect(replyView(post({ status: "RETURNED" }), matched, "poster")!.phone).toBeNull();
    expect(replyView(post({ status: "RETURNED" }), matched, "replier")).toMatchObject({ phone: null, proof: null });
  });

  it("drops numbers, proof and turns when an admin hides the post", () => {
    const hidden = post({ status: "MATCHED", hiddenAt: now });
    expect(replyView(hidden, reply({ status: "MATCHED" }), "poster")!.phone).toBeNull();
    expect(replyView(hidden, reply({ status: "MATCHED" }), "replier")).toMatchObject({ phone: null, proof: null });
    expect(replyView(post({ hiddenAt: now }), reply(), "poster")!.myTurn).toBe(false);
  });

  it("nobody can answer while the post is matched with someone else", () => {
    expect(replyView(post({ status: "MATCHED" }), reply(), "poster")!.myTurn).toBe(false);
  });
});

describe("happenedProblem", () => {
  const day = (s: string) => new Date(`${s}T00:00:00Z`);
  it("accepts today back to a year ago (Sri Lanka days)", () => {
    expect(happenedProblem(day("2026-12-24"), now)).toBeNull();
    expect(happenedProblem(day("2025-12-24"), now)).toBeNull();
    // 20:00 UTC is already the 25th in Sri Lanka.
    expect(happenedProblem(day("2026-12-25"), new Date("2026-12-24T20:00:00Z"))).toBeNull();
  });
  it("refuses the future and anything older", () => {
    expect(happenedProblem(day("2026-12-25"), now)).toMatch(/future/);
    expect(happenedProblem(day("2025-12-23"), now)).toMatch(/last year/);
  });
});

describe("list filters", () => {
  it("lists only open, visible posts from the last 90 days", () => {
    expect(listedPostWhere(now)).toEqual({ status: "OPEN", hiddenAt: null, createdAt: { gte: new Date("2026-09-25T06:30:00Z") } });
  });

  it("reads good values and drops bad ones", () => {
    expect(parsePostFilters({ kind: "lost", type: "phone", event: " Neon Jungle ", q: " iphone ", page: "2" })).toEqual({
      kind: "LOST",
      category: "PHONE",
      event: "Neon Jungle",
      q: "iphone",
      page: 2,
    });
    expect(parsePostFilters({ kind: "stolen", type: "drugs", event: "", q: " ", page: "-1" })).toEqual({ page: 1 });
    expect(parsePostFilters({ kind: ["found", "lost"], page: "1.5" })).toEqual({ kind: "FOUND", page: 1 });
  });

  it("narrows the listed posts and never searches private fields", () => {
    const where = postListWhere({ kind: "FOUND", category: "KEYS_ID", event: "NYE", q: "keys", page: 1 }, now);
    expect(where).toMatchObject({ status: "OPEN", hiddenAt: null, kind: "FOUND", category: "KEYS_ID", eventName: "NYE" });
    expect(JSON.stringify(where)).not.toMatch(/proofDetail|contactPhone/);
  });

  it("builds links that keep the filters", () => {
    expect(postsHref({ page: 1 })).toBe("/lost-found");
    expect(postsHref({ kind: "LOST", category: "BAG_WALLET", q: "bag", page: 1 }, 3)).toBe("/lost-found?kind=lost&type=bag-wallet&q=bag&page=3");
    expect(parsePostFilters({ type: "bag-wallet" }).category).toBe("BAG_WALLET");
  });

  it("counts pages", () => {
    expect([pageCount(0), pageCount(24), pageCount(25)]).toEqual([1, 1, 2]);
  });
});

describe("myTurnWhere", () => {
  it("covers the owner's check, the finder's check on their own post, and on someone's lost post", () => {
    const open = { status: "OPEN", hiddenAt: null };
    expect(myTurnWhere("u1")).toEqual({
      OR: [
        { status: "OWNER_CHECK", post: { ...open, kind: "LOST", userId: "u1" } },
        { status: "FINDER_CHECK", post: { ...open, kind: "FOUND", userId: "u1" } },
        { status: "FINDER_CHECK", userId: "u1", post: { ...open, kind: "LOST" } },
      ],
    });
  });
});

describe("publicName", () => {
  it("is the first name, or a neutral word", () => {
    expect(publicName("Nimal Perera")).toBe("Nimal");
    expect(publicName(null)).toBe("Someone");
    expect(publicName("  ")).toBe("Someone");
  });
});

describe("replyStatusText", () => {
  it("tells each side what happens next", () => {
    expect(replyStatusText("LOST", { side: "poster", status: "OWNER_CHECK", myTurn: true }, "OPEN")).toMatch(/is this yours/);
    expect(replyStatusText("LOST", { side: "replier", status: "OWNER_CHECK", myTurn: false }, "OPEN")).toMatch(/Waiting for the owner/);
    expect(replyStatusText("LOST", { side: "replier", status: "FINDER_CHECK", myTurn: true }, "OPEN")).toMatch(/proof match/);
    expect(replyStatusText("FOUND", { side: "poster", status: "FINDER_CHECK", myTurn: true }, "OPEN")).toMatch(/proof match/);
    expect(replyStatusText("FOUND", { side: "replier", status: "FINDER_CHECK", myTurn: false }, "OPEN")).toMatch(/Waiting for the finder/);
    expect(replyStatusText("LOST", { side: "replier", status: "OWNER_CHECK", myTurn: false }, "MATCHED")).toMatch(/On hold/);
    expect(replyStatusText("LOST", { side: "poster", status: "MATCHED", myTurn: false }, "RETURNED")).toBe("Returned");
  });

  it("knows who holds the item", () => {
    expect([whoIsFinder("LOST"), whoIsFinder("FOUND")]).toEqual(["replier", "poster"]);
  });
});
