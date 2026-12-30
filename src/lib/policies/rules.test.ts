import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { POLICIES, POLICIES_ARE_DRAFT, SELLER_TERMS_VERSION, acceptsCurrentTerms } from "./rules";

describe("policies", () => {
  it("every linked policy has a page", () => {
    for (const p of POLICIES) expect(existsSync(`src/app${p.href}/page.tsx`), p.href).toBe(true);
  });

  it("has no open question left once the text is final", () => {
    const files = execFileSync("grep", ["-rl", "<ToConfirm>", "src/app", "src/components"], { encoding: "utf8" })
      .split("\n")
      .filter((f) => f && !f.endsWith("/policy-page.tsx"));
    // Still a draft: open questions are expected, and every page says so.
    if (POLICIES_ARE_DRAFT) return expect(files.length).toBeGreaterThan(0);
    expect(files).toEqual([]);
    expect(SELLER_TERMS_VERSION).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("accepts only the version on the site now", () => {
    expect(acceptsCurrentTerms(SELLER_TERMS_VERSION)).toBe(true);
    for (const v of [null, "", "on", "draft-0", new File([], SELLER_TERMS_VERSION)]) expect(acceptsCurrentTerms(v)).toBe(false);
  });
});
