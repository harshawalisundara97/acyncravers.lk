import { readFileSync } from "node:fs";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { mockCloudinary, pngFile } from "./cloudinary-mock";
import { ADMIN, SERVER_LOG } from "./e2e-env.mjs";

/**
 * COD launch path (T-15, T-37): apply → approve → bank-slip subscribe → delivery fees → add product → guest COD
 * order → ship → deliver → cash recorded → commission → return and refund → reconciliation; plus a cancellation.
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
    await vendor.getByLabel("Mobile number").fill("123"); // refused below
    await vendor.getByLabel("NIC number").fill("901234567V");
    await upload(vendor, "Document 1 (required)", "nic.png");
    await vendor.getByLabel("Bank", { exact: true }).fill("E2E Bank");
    await vendor.getByLabel("Branch").fill("Colombo");
    await vendor.getByLabel("Account holder name").fill(VENDOR.name);
    await vendor.getByLabel("Account number").fill("1234567890");
    await vendor.getByLabel(/accept the Seller terms/).check();
    await vendor.getByRole("button", { name: "Submit application" }).click();

    // A refusal keeps everything typed, so only the mistake needs correcting.
    await expect(vendor.getByText("Enter a Sri Lankan mobile number")).toBeVisible();
    await expect(vendor.getByLabel("Shop name")).toHaveValue(SHOP);
    await expect(vendor.getByLabel("Account number")).toHaveValue("1234567890");
    await expect(vendor.getByLabel(/accept the Seller terms/)).toBeChecked();
    await vendor.getByLabel("Mobile number").fill(VENDOR.phone);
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

  await test.step("launch commission is 5%, vendor sets delivery fees", async () => {
    await admin.goto("/admin/finance");
    admin.on("dialog", (d) => d.accept());
    vendor.on("dialog", (d) => d.accept());
    guest.on("dialog", (d) => d.accept());
    await expect(admin.getByLabel("Commission on items (%)")).toHaveValue("5");
    await admin.getByRole("button", { name: "Save settings" }).click();
    await expect(admin.getByText("Saved.")).toBeVisible();

    await guest.goto(`/shop?q=${encodeURIComponent(PRODUCT)}`);
    await guest.getByRole("link", { name: new RegExp(PRODUCT) }).first().click();
    await expect(guest.getByText("This shop hasn't set its delivery fee yet")).toBeVisible();
    // The words of a search match in any order, and all of them are needed.
    await guest.goto(`/shop?q=${encodeURIComponent("stick neon")}`);
    await expect(guest.getByRole("link", { name: new RegExp(PRODUCT) })).toBeVisible();
    await guest.goto(`/shop?q=${encodeURIComponent("stick umbrella")}`);
    await expect(guest.getByText("No products found.")).toBeVisible();

    await vendor.goto("/vendor");
    await vendor.getByRole("link", { name: "set your delivery fee" }).click();
    await vendor.getByLabel("Standard fee (LKR)").fill("350");
    await vendor.getByLabel("Free delivery from (LKR, optional)").fill("oops");
    await vendor.getByText("Different fee for some districts").click();
    await vendor.getByLabel("Jaffna").fill("600");
    await vendor.getByRole("button", { name: "Save delivery fees" }).click();
    await expect(vendor.getByText("Free delivery threshold must be an amount in LKR")).toBeVisible();
    await expect(vendor.getByLabel("Jaffna")).toHaveValue("600"); // a refused form keeps what was typed
    await vendor.getByLabel("Free delivery from (LKR, optional)").fill("10000");
    await vendor.getByRole("button", { name: "Save delivery fees" }).click();
    await expect(vendor.getByText("Saved.")).toBeVisible();
  });

  // Opened before the first sale, saved after it (see below).
  const staleEdit = await vendor.context().newPage();
  await staleEdit.goto("/vendor/products");
  await staleEdit.getByRole("link", { name: PRODUCT }).click();
  await expect(staleEdit.getByLabel("Stock")).toHaveValue("5");

  await test.step("guest finds the product and places a COD order", async () => {
    await guest.goto(`/shop?q=${encodeURIComponent(PRODUCT)}`);
    await guest.getByRole("link", { name: new RegExp(PRODUCT) }).first().click();
    await expect(guest.getByRole("heading", { name: PRODUCT })).toBeVisible();
    await expect(guest.getByText(/Delivery LKR 350\.00 – LKR 600\.00, by district/)).toBeVisible();
    await guest.getByRole("button", { name: "Add to cart" }).click();
    await expect(guest.getByText("Added to cart")).toBeVisible();

    await guest.goto("/cart");
    await expect(guest.getByText("Standard delivery fee. Choose your district for the exact one.")).toBeVisible();
    await guest.getByLabel("Deliver to").selectOption("Jaffna");
    await expect(guest.getByText("LKR 3,100.00")).toBeVisible();

    await guest.goto("/checkout");
    await expect(guest.getByLabel("District")).toHaveValue("Jaffna");
    await guest.getByLabel("Full name").fill(GUEST.name);
    await guest.getByLabel("Mobile number").fill(GUEST.phone);
    await guest.getByLabel("Address", { exact: true }).fill("1 Galle Road");
    await guest.getByLabel("City").fill("Colombo");
    await guest.getByLabel("District").selectOption("Colombo");
    await expect(guest.getByText("LKR 2,850.00")).toBeVisible();
    await expect(guest.getByRole("radio", { name: /card/i })).toHaveCount(0); // card payments are off
    await expect(guest.getByRole("radio", { name: /Cash on delivery/ })).toBeChecked();

    // A refused order keeps the district and everything typed.
    await guest.getByLabel("Mobile number").fill("123");
    await guest.getByRole("button", { name: "Place order" }).click();
    await expect(guest.getByText(/Enter a Sri Lankan mobile number/)).toBeVisible();
    await expect(guest.getByLabel("District")).toHaveValue("Colombo");
    await expect(guest.getByLabel("City")).toHaveValue("Colombo");
    await guest.getByLabel("Mobile number").fill(GUEST.phone);

    // The same cart submitted from a second tab, arriving after the first order: still one order.
    const tab = await guest.context().newPage();
    await tab.goto("/checkout");
    await tab.getByLabel("Full name").fill(GUEST.name);
    await tab.getByLabel("Mobile number").fill(GUEST.phone);
    await tab.getByLabel("Address", { exact: true }).fill("1 Galle Road");
    await tab.getByLabel("City").fill("Colombo");
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    let sent = () => {};
    const submitted = new Promise<void>((resolve) => (sent = resolve));
    await tab.route("**/checkout", async (route) => {
      if (route.request().method() !== "POST" || !(route.request().postData() ?? "").includes("checkoutKey")) return route.continue();
      sent();
      await held;
      await route.continue();
    });
    await tab.getByRole("button", { name: "Place order" }).click();
    await submitted;

    await guest.getByRole("button", { name: "Place order" }).click();
    await expect(guest).toHaveURL(/\/orders\/[^/?]+\?placed=1$/);
    release();
    await expect(tab).toHaveURL(guest.url());
    await tab.close();
    orderNumber = decodeURIComponent(/\/orders\/([^/?]+)/.exec(guest.url())![1]);
    await expect(guest.getByText(orderNumber).first()).toBeVisible();

    await expectSms("+94779876543", `order ${orderNumber} placed`);
    await expectSms("+94771234567", `new order ${orderNumber} for ${SHOP}`);
  });

  await test.step("saving a product page opened before the sale keeps the stock that is left", async () => {
    await staleEdit.getByLabel("Description").fill("Edited while it was selling.");
    await staleEdit.getByRole("button", { name: "Save changes" }).click();
    await expect(staleEdit).toHaveURL(/\/vendor\/products$/);
    await staleEdit.getByRole("link", { name: PRODUCT }).click();
    await expect(staleEdit.getByLabel("Description")).toHaveValue("Edited while it was selling.");
    await expect(staleEdit.getByLabel("Stock")).toHaveValue("4"); // 5 − one order, although two tabs submitted it
    await staleEdit.close();
  });

  await test.step("vendor confirms and ships the order", async () => {
    await vendor.goto("/vendor/orders");
    await vendor.getByRole("link", { name: new RegExp(orderNumber) }).click();
    await vendor.getByRole("button", { name: "Confirm order" }).click();
    await vendor.getByLabel("Courier").fill(COURIER);
    await vendor.getByLabel("Tracking number (optional)").fill(TRACKING);
    await vendor.getByLabel("Who collects the cash?").selectOption("VENDOR");
    await vendor.getByRole("button", { name: "Mark shipped" }).click();
    await expect(vendor.getByRole("button", { name: "Mark delivered" })).toBeVisible();
    await expectSms("+94779876543", `shipped your order ${orderNumber} via ${COURIER}, tracking ${TRACKING}`);
  });

  await test.step("guest sees the shipment on the tracking page", async () => {
    await guest.goto(`/orders/${encodeURIComponent(orderNumber)}`);
    await expect(guest.getByText(TRACKING)).toBeVisible();
    await expect(guest.getByText(COURIER).first()).toBeVisible();
  });

  await test.step("vendor delivers and records the cash; commission is due", async () => {
    await vendor.getByRole("button", { name: "Mark delivered" }).click();
    await expect(vendor.getByText("Delivered — cash not yet recorded by the shop")).toBeVisible();
    await vendor.getByLabel("Cash received (LKR)").fill("2000");
    await vendor.getByRole("button", { name: "Record cash received" }).click();
    await expect(vendor.getByText("Less than the order total")).toBeVisible();
    await expect(vendor.getByLabel("Cash received (LKR)")).toHaveValue("2000");
    await vendor.getByLabel("Cash received (LKR)").fill("2850");
    await vendor.getByRole("button", { name: "Record cash received" }).click();
    await expect(vendor.getByText("Received by the shop")).toBeVisible();
    await vendor.goto("/vendor/finance");
    await expect(vendor.getByText("The shop owes acyncravers.lk LKR 125.00")).toBeVisible();
    await expect(vendor.getByText("Bank: E2E Bank")).toBeVisible();
  });

  await test.step("admin sees matching books and records the shop's payment", async () => {
    await admin.goto("/admin/finance");
    await expect(admin.getByText("Everything matches.")).toBeVisible();
    const csv = await admin.request.get("/admin/finance/export?report=orders");
    expect(csv.headers()["content-type"]).toContain("text/csv");
    expect(await csv.text()).toContain(orderNumber);
    expect((await guest.request.get("/admin/finance/export?report=orders")).url()).toContain("/sign-in");
    await admin.getByRole("link", { name: SHOP }).click();
    await admin.getByLabel("Bank reference").fill("E2E-REF-1");
    await admin.getByRole("button", { name: "Record payment" }).click();
    await expect(admin.getByText("Settled — nothing owed either way")).toBeVisible();
  });

  await test.step("guest asks for a refund, vendor approves, receives and refunds", async () => {
    await guest.reload();
    await guest.getByRole("link", { name: /Return items or ask for a refund/ }).click();
    await guest.getByLabel(new RegExp(PRODUCT)).selectOption("1");
    await guest.getByLabel("Why?").selectOption("DAMAGED");
    await guest.getByLabel("What happened?").fill("It does not glow at all.");
    await guest.getByRole("button", { name: "Send request" }).click();
    await expect(guest.getByText("You have already asked about every item")).toBeVisible();
    await expectSms("+94771234567", `for order ${orderNumber}, LKR 2,850.00`);

    await vendor.goto("/vendor/returns");
    await vendor.getByRole("link", { name: /RET-/ }).click();
    await vendor.getByRole("button", { name: "Approve" }).click();
    await vendor.getByLabel(/Put the items back into stock/).check();
    await vendor.getByRole("button", { name: "Items received" }).click();
    await vendor.getByLabel("How was it paid?").selectOption("CASH");
    await vendor.getByLabel(/Transfer reference/).fill("Given to customer");
    await vendor.getByRole("button", { name: "Record refund as paid" }).click();
    await expect(vendor.getByText("Refunded", { exact: true })).toBeVisible();
    await expectSms("+94779876543", `for order ${orderNumber} is marked as paid`);
    await guest.goto(`/orders/${encodeURIComponent(orderNumber)}`);
    await expect(guest.getByText("Cash on delivery · refunded")).toBeVisible();

    await admin.goto("/admin/finance");
    await expect(admin.getByText("Everything matches.")).toBeVisible();
    await expect(admin.getByText("acyncravers.lk owes the shop LKR 125.00")).toBeVisible(); // commission given back
  });

  await test.step("guest cancels a second order before it ships", async () => {
    await guest.goto(`/shop?q=${encodeURIComponent(PRODUCT)}`);
    await guest.getByRole("link", { name: new RegExp(PRODUCT) }).first().click();
    await guest.getByRole("button", { name: "Add to cart" }).click();
    await expect(guest.getByText("Added to cart")).toBeVisible();
    await guest.goto("/checkout");
    await guest.getByLabel("Full name").fill(GUEST.name);
    await guest.getByLabel("Mobile number").fill(GUEST.phone);
    await guest.getByLabel("Address", { exact: true }).fill("1 Galle Road");
    await guest.getByLabel("City").fill("Colombo");
    await guest.getByRole("button", { name: "Place order" }).click();
    await expect(guest).toHaveURL(/placed=1$/);
    await guest.getByText(`Cancel items from ${SHOP}`).click();
    await guest.getByRole("button", { name: "Cancel these items" }).click();
    await expect(guest.getByRole("heading", { name: "Order cancelled" })).toBeVisible();
    const second = decodeURIComponent(/\/orders\/([^/?]+)/.exec(guest.url())![1]);
    await expectSms("+94771234567", `order ${second} was cancelled by the customer`);
  });

  await test.step("after sign-out, the next person on the browser can't see the customer's order", async () => {
    const shared = await newPage(browser);
    await shared.goto("/sign-up?callbackUrl=%2Fshop");
    await shared.getByLabel("Name", { exact: true }).fill("E2E Customer");
    await shared.getByLabel("Email").fill("e2e-customer@example.com");
    await shared.getByLabel("Password").fill("e2e-customer-password");
    await shared.getByRole("button", { name: "Create account" }).click();
    await expect(shared).toHaveURL(/\/shop$/);
    await shared.goto(`/shop?q=${encodeURIComponent(PRODUCT)}`);
    await shared.getByRole("link", { name: new RegExp(PRODUCT) }).first().click();
    await shared.getByRole("button", { name: "Add to cart" }).click();
    await expect(shared.getByText("Added to cart")).toBeVisible();
    await shared.goto("/checkout");
    await shared.getByLabel("Full name").fill("E2E Customer");
    await shared.getByLabel("Mobile number").fill("0775550000");
    await shared.getByLabel("Address", { exact: true }).fill("77 Private Lane");
    await shared.getByLabel("City").fill("Kandy");
    await shared.getByLabel("District").selectOption("Kandy");
    await shared.getByRole("button", { name: "Place order" }).click();
    await expect(shared).toHaveURL(/placed=1$/);
    await expect(shared.getByText(/77 Private Lane/)).toBeVisible();
    const own = new URL(shared.url()).pathname;

    await shared.getByRole("button", { name: "Sign out" }).click();
    await expect(shared.getByRole("link", { name: "Sign in" }).first()).toBeVisible();
    const cannotSee = async () => {
      await shared.goto(own);
      await expect(shared.getByText("This page could not be found.")).toBeVisible();
      await expect(shared.getByText(/77 Private Lane/)).toHaveCount(0);
      await shared.goto("/orders");
      await expect(shared.getByRole("heading", { name: "Look up an order" })).toBeVisible();
      await expect(shared.getByRole("link", { name: new RegExp(own.split("/").pop()!) })).toHaveCount(0);
    };
    await cannotSee();
    await signIn(shared, VENDOR.email, VENDOR.password, "/shop");
    await cannotSee();
    await shared.context().close();
  });

  await test.step("search engines are kept off a copy that isn't the live site", async () => {
    const robots = await guest.request.get("/robots.txt");
    expect(await robots.text()).toContain("Disallow: /");
    expect(robots.headers()["x-robots-tag"]).toContain("noindex");
    const sitemap = await (await guest.request.get("/sitemap.xml")).text();
    expect(sitemap).toContain("/shop/e2e-glow-shop/");
    expect(sitemap).not.toContain("/orders");
  });

  await test.step("pages that don't exist answer 404, real ones 200", async () => {
    const status = async (path: string) => (await guest.request.get(path)).status();
    for (const path of ["/shop/none", "/shop/e2e-glow-shop/none", "/categories/none", "/events/none", "/rentals/e2e-glow-shop/none"]) {
      expect(await status(path), path).toBe(404);
    }
    expect(await status("/shop/e2e-glow-shop")).toBe(200);
  });

  await test.step("screens fit a phone", async () => {
    for (const [page, path] of [
      [guest, `/orders/${encodeURIComponent(orderNumber)}`],
      [vendor, "/vendor/finance"],
      [vendor, "/vendor/delivery"],
      [admin, "/admin/finance"],
      [admin, `/admin/orders/${encodeURIComponent(orderNumber)}`],
    ] as const) {
      await page.setViewportSize({ width: 390, height: 844 });
      expect((await page.goto(path))?.ok(), path).toBe(true);
      await expect(page.getByText("This page could not be found.")).toHaveCount(0);
      await expect(page.getByText("Loading…")).toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(390);
      await page.screenshot({ path: `e2e/.output/phone${path.replace(/\W+/g, "-")}.png`, fullPage: true });
    }
  });
});
