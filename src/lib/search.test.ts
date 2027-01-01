import { describe, expect, it } from "vitest";
import { MAX_SEARCH_WORDS, matchEveryWord, searchWords } from "./search";

describe("searchWords", () => {
  it("splits on any spacing and drops repeats", () => {
    expect(searchWords("  backpack   Holographic\tbackpack BACKPACK ")).toEqual(["backpack", "Holographic"]);
    expect(searchWords("   ")).toEqual([]);
  });

  it("limits how many words reach the database", () => {
    expect(searchWords(Array.from({ length: 50 }, (_, i) => `w${i}`).join(" "))).toHaveLength(MAX_SEARCH_WORDS);
  });
});

describe("matchEveryWord", () => {
  it("needs every word, each in any of the fields", () => {
    const where = matchEveryWord("led gloves", (contains) => [{ name: contains }, { description: contains }]);
    const led = { contains: "led", mode: "insensitive" };
    const gloves = { contains: "gloves", mode: "insensitive" };
    expect(where).toEqual([
      { OR: [{ name: led }, { description: led }] },
      { OR: [{ name: gloves }, { description: gloves }] },
    ]);
  });
});
