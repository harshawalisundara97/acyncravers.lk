// Shared E2E settings (Playwright config, server bootstrap, specs). Test-only values — nothing here is a real secret.
import "dotenv/config";

export const E2E_PORT = 3100;
export const BASE_URL = `http://localhost:${E2E_PORT}`;
export const SERVER_LOG = "e2e/.output/server.log";

export const ADMIN = { email: "e2e-admin@example.com", password: "e2e-admin-password" };

// Fake Cloudinary account: the browser's upload request is mocked (e2e/cloudinary-mock.ts) and answered
// with a response signed with this secret, so the server's real signature checks run unchanged.
export const CLOUDINARY = { cloudName: "e2e-cloud", apiKey: "e2e-key", apiSecret: "e2e-secret-not-real" };

/** Dedicated E2E database (wiped on every run): E2E_DATABASE_URL, or DATABASE_URL with the db renamed. */
export function e2eDatabaseUrl() {
  const raw = process.env.E2E_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!raw) throw new Error("Set DATABASE_URL (or E2E_DATABASE_URL) in .env");
  const url = new URL(raw);
  if (!process.env.E2E_DATABASE_URL) url.pathname = "/acyncravers_e2e";
  const name = url.pathname.slice(1);
  if (!name.endsWith("_e2e")) throw new Error(`Refusing to use "${name}" for E2E: the name must end with _e2e (it is wiped).`);
  return url.toString();
}

/** Env for the E2E Next.js server; overrides .env (process env wins). */
export function serverEnv() {
  return {
    DATABASE_URL: e2eDatabaseUrl(),
    NEXT_DIST_DIR: ".next-e2e",
    NEXT_PUBLIC_SITE_URL: BASE_URL,
    SEED_ADMIN_EMAIL: ADMIN.email,
    SEED_ADMIN_PASSWORD: ADMIN.password,
    AUTH_TRUST_HOST: "true", // a production server only accepts localhost when told to
    AUTH_SECRET: process.env.AUTH_SECRET || "e2e-auth-secret-not-real-0123456789",
    CLOUDINARY_CLOUD_NAME: CLOUDINARY.cloudName,
    CLOUDINARY_API_KEY: CLOUDINARY.apiKey,
    CLOUDINARY_API_SECRET: CLOUDINARY.apiSecret,
    NOTIFICATIONS_MODE: "test",
    // COD only: no PayHere card option in E2E.
    PAYHERE_MERCHANT_ID: "",
    PAYHERE_MERCHANT_SECRET: "",
    PLATFORM_BANK_DETAILS: "Bank: E2E Bank | Account no: 000000",
    CRON_SECRET: "e2e-cron-secret",
    AUTH_GOOGLE_ID: "",
    AUTH_GOOGLE_SECRET: "",
  };
}
