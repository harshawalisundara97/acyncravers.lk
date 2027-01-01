import { describe, expect, it } from "vitest";
import { assertDemoIsIsolated, demoDatabaseId, demoProblems } from "./demo";

const REF = "abcdefghijklmnopqrst";
const POOLED = `postgresql://postgres.${REF}:pw@aws-1-ap-southeast-1.pooler.supabase.com:6543/postgres`;
const DIRECT = `postgresql://postgres:pw@db.${REF}.supabase.co:5432/postgres`;
const NEON = "postgresql://owner:s3cret@ep-cool-1-pooler.ap-southeast-1.aws.neon.tech/neondb";
const demo = { DEMO_SITE: "true", DEMO_DATABASE: REF, DATABASE_URL: POOLED, DIRECT_URL: DIRECT, NOTIFICATIONS_MODE: "test" };

describe("demoDatabaseId", () => {
  it("names a Supabase project by its ref, pooled or direct, and a local database by port and name", () => {
    expect(demoDatabaseId(POOLED)).toBe(REF);
    expect(demoDatabaseId(DIRECT)).toBe(REF);
    expect(demoDatabaseId("postgresql://postgres:pw@127.0.0.1:55440/postgres")).toBe("local:55440/postgres");
  });

  it("knows no other database, lookalike hosts included", () => {
    for (const url of [NEON, "", "nonsense", undefined, `postgresql://u:p@db.${REF}.supabase.co.evil.test/postgres`, "postgresql://postgres:pw@aws-1.pooler.supabase.com:6543/postgres"]) {
      expect(demoDatabaseId(url), String(url)).toBeNull();
    }
  });
});

describe("address options", () => {
  it("allows encryption settings, but none that could lead to another database", () => {
    expect(demoDatabaseId(`${POOLED}?sslmode=verify-full&sslrootcert=/tmp/ca.crt`)).toBe(REF);
    for (const option of ["host=ep-x.neon.tech", "port=5432", "user=postgres.other", "database=neondb", "options=x"]) {
      expect(demoDatabaseId(`${POOLED}?${option}`), option).toBeNull();
    }
  });
});

describe("demoProblems", () => {
  it("accepts the named demo database only", () => {
    expect(demoProblems(demo)).toEqual([]);
    expect(demoProblems({ ...demo, DIRECT_URL: undefined })).toEqual([]);
    expect(demoProblems({ ...demo, DEMO_DATABASE: "" })).toHaveLength(1);
    expect(demoProblems({ ...demo, DEMO_DATABASE: "otherprojectref" })).toHaveLength(2);
    expect(demoProblems({ ...demo, DIRECT_URL: NEON })).toHaveLength(1);
  });

  it("refuses Production, live messages and live payments", () => {
    for (const bad of [{ VERCEL_ENV: "production" }, { NOTIFICATIONS_MODE: "live" }, { PAYHERE_MODE: "live" }]) {
      expect(demoProblems({ ...demo, ...bad })).toHaveLength(1);
    }
  });
});

describe("assertDemoIsIsolated", () => {
  it("leaves every non-demo site alone, Production on Neon included", () => {
    expect(() => assertDemoIsIsolated({ DATABASE_URL: NEON, VERCEL_ENV: "production", NOTIFICATIONS_MODE: "live" })).not.toThrow();
  });

  it("stops a demo on the Production database without printing its address", () => {
    const run = () => assertDemoIsIsolated({ ...demo, DATABASE_URL: NEON });
    expect(run).toThrow(/refused to start/);
    expect(run).not.toThrow(/s3cret|neon\.tech/);
  });
});
