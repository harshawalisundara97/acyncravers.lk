import { describe, expect, it } from "vitest";
import { MAX_SEARCH_WORDS, matchEveryWord, phoneMatches, searchWords } from "./search";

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

describe("phoneMatches", () => {
  const tried = (word: string) => phoneMatches({ contains: word, mode: "insensitive" }).map((c) => c.contains);

  it("also looks for a number the way it is stored", () => {
    expect(tried("0771234567")).toEqual(["0771234567", "+94771234567"]);
    expect(tried("077-123-4567")).toEqual(["077-123-4567", "+94771234567"]);
  });

  it("leaves everything else as typed", () => {
    for (const word of ["+94771234567", "1234567", "0112", "ACR-270102-ABCDEF", "nimal", "-"]) expect(tried(word)).toEqual([word]);
  });
});
