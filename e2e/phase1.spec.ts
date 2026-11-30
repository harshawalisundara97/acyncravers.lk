import { readFileSync } from "node:fs";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { mockCloudinary, pngFile } from "./cloudinary-mock";
import { ADMIN, SERVER_LOG } from "./e2e-env.mjs";

/**
 * Phase 1 happy path (T-15): apply → approve → bank-slip subscribe → add product → guest COD order → ship.
 * Cloudinary is mocked in the browser (cloudinary-mock.ts); SMS/email run in test mode and are read from
 * the server log. Runs against a fresh database (e2e/start-server.mjs).
 */

const VENDOR = { name: "E2E Vendor", email: "e2e-vendor@example.com", password: "e2e-vendor-password", phone: "0771234567" };
const SHOP = "E2E Glow Shop";
const PRODUCT = "E2E Neon Glow Stick";
const GUEST = { name: "E2E Guest", phone: "0779876543" };
const COURIER = "Domex";
const TRACKING = "E2E-TRACK-123";

const serverLog = () => {
  try {
    return readFileSync(SERVER_LOG, "utf8");
  } catch {
    return "";
  }
};
/** Waits for a test-mode SMS line (`[notifications:test] SMS to <phone>: …`) containing `text`. */
async function expectSms(phone: string, text: string) {
  await expect
    .poll(
      () => serverLog().split("\n").some((l) => l.includes(`[notifications:test] SMS to ${phone}:`) && l.includes(text)),
      { message: `SMS to ${phone} containing "${text}"`, timeout: 30_000 },
    )
    .toBe(true);
}

async function newPage(browser: Browser): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await mockCloudinary(page);
  return page;
}

async function signIn(page: Page, email: string, password: string, callbackUrl: string) {
  await page.goto(`/sign-in?callbackUrl=${encodeURIComponent(callbackUrl)}`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(new RegExp(`${callbackUrl}$`));
}

/** Picks a file on an <ImageUpload> and waits for the (mocked) upload to finish. */
async function upload(page: Page, label: string, fileName: string) {
  await page.getByLabel(label, { exact: true }).setInputFiles(pngFile(fileName));
  await expect(page.getByRole("button", { name: "Uploading…" })).toHaveCount(0);
}

test("Phase 1: vendor onboarding to a shipped guest COD order", async ({ browser }) => {
  const vendor = await newPage(browser);
  const admin = await newPage(browser);
  const guest = await newPage(browser);
  let orderNumber = "";

  await test.step("customer signs up and applies as a vendor", async () => {
    await vendor.goto("/sign-up?callbackUrl=%2Fbecome-a-vendor");
    await vendor.getByLabel("Name", { exact: true }).fill(VENDOR.name);
    await vendor.getByLabel("Email").fill(VENDOR.email);
    await vendor.getByLabel("Password").fill(VENDOR.password);
    await vendor.getByRole("button", { name: "Create account" }).click();
    await expect(vendor).toHaveURL(/\/become-a-vendor$/);

    await vendor.getByLabel("Shop name").fill(SHOP);
    await vendor.getByLabel("Mobile number").fill(VENDOR.phone);
    await vendor.getByLabel("NIC number").fill("901234567V");
    await upload(vendor, "Document 1 (required)", "nic.png");
    await vendor.getByLabel("Bank", { exact: true }).fill("E2E Bank");
    await vendor.getByLabel("Branch").fill("Colombo");
    await vendor.getByLabel("Account holder name").fill(VENDOR.name);
    await vendor.getByLabel("Account number").fill("1234567890");
    await vendor.getByRole("button", { name: "Submit application" }).click();
    await expect(vendor.getByRole("heading", { name: "Application under review" })).toBeVisible();
  });

  await test.step("admin approves the application", async () => {
    await signIn(admin, ADMIN.email, ADMIN.password, "/admin/vendors");
    await admin.getByRole("link", { name: new RegExp(SHOP) }).click();
    await admin.getByRole("button", { name: "Approve" }).click();
    await expect(admin).toHaveURL(/\/admin\/vendors$/);
    await expectSms("+94771234567", `${SHOP} is approved`);
  });

  await test.step("vendor opens the shop and submits a bank slip", async () => {
    await vendor.goto("/become-a-vendor");
    await expect(vendor.getByRole("heading", { name: "You're approved!" })).toBeVisible();
    await vendor.getByRole("button", { name: "Go to my shop" }).click();
    await expect(vendor).toHaveURL(/\/vendor$/);

    await vendor.goto("/vendor/subscription");
    await vendor.getByRole("radio", { name: /Basic/ }).check();
    await upload(vendor, "Bank transfer slip", "slip.png");
    await vendor.getByRole("button", { name: "Submit payment slip" }).click();
    await expect(vendor.getByText("A slip is waiting for review")).toBeVisible();
  });

  await test.step("admin verifies the slip", async () => {
    await admin.goto("/admin/subscriptions");
    await expect(admin.getByText(SHOP)).toBeVisible();
    await admin.getByRole("button", { name: "Verify — activate 1 month" }).click();
    await expect(admin.getByText("No pending payments.")).toBeVisible();
  });

  await test.step("vendor adds an active product", async () => {
    await vendor.goto("/vendor/products/new");
    await vendor.getByLabel("Name", { exact: true }).fill(PRODUCT);
    await vendor.getByLabel("Description").fill("Bright neon glow stick for the rave.");
    await vendor.getByLabel("Category").selectOption({ label: "Glow & LED" });
    await vendor.locator("#price").fill("2500"); // the variant row has its own "Price (LKR)"
    await vendor.getByLabel("Visibility").selectOption("ACTIVE");
    await vendor.getByLabel("Stock").fill("5");
    await upload(vendor, "Add image", "product.png");
    await expect(vendor.getByAltText("Product image 1")).toBeVisible();
    await vendor.getByRole("button", { name: "Create product" }).click();
    await expect(vendor).toHaveURL(/\/vendor\/products$/);
    await expect(vendor.getByRole("link", { name: PRODUCT })).toBeVisible();
  });

  await test.step("guest finds the product and places a COD order", async () => {
    await guest.goto(`/shop?q=${encodeURIComponent(PRODUCT)}`);
    await guest.getByRole("link", { name: new RegExp(PRODUCT) }).first().click();
    await expect(guest.getByRole("heading", { name: PRODUCT })).toBeVisible();
    await guest.getByRole("button", { name: "Add to cart" }).click();
    await expect(guest.getByText("Added to cart")).toBeVisible();

    await guest.goto("/checkout");
    await guest.getByLabel("Full name").fill(GUEST.name);
    await guest.getByLabel("Mobile number").fill(GUEST.phone);
    await guest.getByLabel("Address", { exact: true }).fill("1 Galle Road");
    await guest.getByLabel("City").fill("Colombo");
    await guest.getByLabel("District").selectOption("Colombo");
    await expect(guest.getByRole("radio", { name: /Cash on delivery/ })).toBeChecked();
    await guest.getByRole("button", { name: "Place order" }).click();
    await expect(guest).toHaveURL(/\/orders\/[^/?]+\?placed=1$/);
    orderNumber = decodeURIComponent(/\/orders\/([^/?]+)/.exec(guest.url())![1]);
    await expect(guest.getByText(orderNumber).first()).toBeVisible();

    await expectSms("+94779876543", `order ${orderNumber} placed`);
    await expectSms("+94771234567", `new order ${orderNumber} for ${SHOP}`);
  });

  await test.step("vendor confirms and ships the order", async () => {
    await vendor.goto("/vendor/orders");
    await vendor.getByRole("link", { name: new RegExp(orderNumber) }).click();
    await vendor.getByRole("button", { name: "Confirm order" }).click();
    await vendor.getByLabel("Courier").fill(COURIER);
    await vendor.getByLabel("Tracking number (optional)").fill(TRACKING);
    await vendor.getByRole("button", { name: "Mark shipped" }).click();
    await expect(vendor.getByRole("button", { name: "Mark delivered" })).toBeVisible();
    await expectSms("+94779876543", `shipped your order ${orderNumber} via ${COURIER}, tracking ${TRACKING}`);
  });

  await test.step("guest sees the shipment on the tracking page", async () => {
    await guest.goto(`/orders/${encodeURIComponent(orderNumber)}`);
    await expect(guest.getByText(TRACKING)).toBeVisible();
    await expect(guest.getByText(COURIER).first()).toBeVisible();
  });
});
