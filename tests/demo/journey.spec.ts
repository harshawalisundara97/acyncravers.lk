import { expect, test, type Browser, type Page } from "@playwright/test";
import { mockCloudinary, pngFile } from "../../e2e/cloudinary-mock";

/**
 * The whole marketplace on the seeded demo (scripts/demo/seed.ts): a new seller, shop, product and customer, one cash
 * order from cart to settled books, then the ways it must fail. Every run adds its own accounts, so it can be repeated.
 * Uploads are mocked in the browser; messages are only logged.
 */
const PASSWORD = process.env.DEMO_PASSWORD ?? "";
const at = (key: string) => `${key}@demo.acyncravers.invalid`;
const run = Date.now().toString().slice(-7);
const SHOP = `Journey Shop ${run} (Demo)`;
const PRODUCT = `Journey Lamp ${run}`;
const SELLER = { name: "Journey Seller", email: at(`journey-seller-${run}`), phone: `077${run}` };
const BUYER = { name: "Journey Customer", email: at(`journey-customer-${run}`), phone: `076${run}` };

async function open(browser: Browser): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await mockCloudinary(page);
  page.on("dialog", (d) => d.accept());
  return page;
}

async function signIn(page: Page, email: string, to: string) {
  await page.goto(`/sign-in?callbackUrl=${encodeURIComponent(to)}`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(new RegExp(`${to}$`));
}

async function signUp(page: Page, who: { name: string; email: string }, to: string) {
  await page.goto(`/sign-up?callbackUrl=${encodeURIComponent(to)}`);
  await page.getByLabel("Name", { exact: true }).fill(who.name);
  await page.getByLabel("Email").fill(who.email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(new RegExp(`${to}$`));
}

async function addToCart(page: Page) {
  await page.goto(`/shop?q=${encodeURIComponent(`${run} lamp`)}`); // not the order the name has them in
  await page.getByRole("link", { name: new RegExp(PRODUCT) }).first().click();
  await page.getByRole("button", { name: "Add to cart" }).click();
  await expect(page.getByText("Added to cart")).toBeVisible();
}

async function fillCheckout(page: Page, who: { name: string; phone: string }) {
  await page.goto("/checkout");
  await page.getByLabel("Full name").fill(who.name);
  await page.getByLabel("Mobile number").fill(who.phone);
  await page.getByLabel("Address", { exact: true }).fill("5 Example Road");
  await page.getByLabel("City").fill("Colombo");
  await page.getByLabel("District").selectOption("Colombo");
}
const place = (page: Page) => page.getByRole("button", { name: "Place order" }).click();
const notFound = (page: Page) => expect(page.getByText("This page could not be found.")).toBeVisible();

test("demo marketplace, from a new seller to settled books", async ({ browser }) => {
  const [admin, seller, buyer] = [await open(browser), await open(browser), await open(browser)];
  let order = "";

  await test.step("every page says it is a demo, and search engines are kept out", async () => {
    const home = await buyer.goto("/");
    expect(home?.headers()["x-robots-tag"]).toContain("noindex");
    await expect(buyer.getByRole("note").filter({ hasText: "Demo site" })).toBeVisible();
    await buyer.goto("/shop");
    await expect(buyer.getByAltText(/^Placeholder picture/).first()).toHaveJSProperty("complete", true);
    expect(await buyer.getByAltText(/^Placeholder picture/).first().evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);
    await buyer.goto("/shop?q=next+season+hoodie");
    await expect(buyer.getByText("No products found.")).toBeVisible(); // a draft
  });

  await test.step("1. admin signs in", () => signIn(admin, at("admin"), "/admin/vendors"));

  await test.step("2–3. seller registers and applies", async () => {
    await signUp(seller, SELLER, "/become-a-vendor");
    await seller.getByLabel("Shop name").fill(SHOP);
    await seller.getByLabel("Mobile number").fill(SELLER.phone);
    await seller.getByLabel("NIC number").fill("000000008V");
    await seller.getByLabel("Document 1 (required)", { exact: true }).setInputFiles(pngFile("demo.png"));
    await expect(seller.getByRole("button", { name: "Uploading…" })).toHaveCount(0);
    await seller.getByLabel("Bank", { exact: true }).fill("Demo Bank");
    await seller.getByLabel("Branch").fill("Demo");
    await seller.getByLabel("Account holder name").fill(SELLER.name);
    await seller.getByLabel("Account number").fill("0000000000");
    await seller.getByLabel(/accept the Seller terms/).check();
    await seller.getByRole("button", { name: "Submit application" }).click();
    await expect(seller.getByRole("heading", { name: "Application under review" })).toBeVisible();
  });

  await test.step("4. admin approves the shop and its first plan payment", async () => {
    await admin.reload();
    await admin.getByRole("link", { name: new RegExp(run) }).click();
    await admin.getByRole("button", { name: "Approve" }).click();
    await expect(admin).toHaveURL(/\/admin\/vendors$/);
    await seller.goto("/become-a-vendor");
    await seller.getByRole("button", { name: "Go to my shop" }).click();
    await expect(seller).toHaveURL(/\/vendor$/);
    await seller.goto("/vendor/subscription");
    await seller.getByRole("radio", { name: /Basic/ }).check();
    await seller.getByLabel("Bank transfer slip", { exact: true }).setInputFiles(pngFile("slip.png"));
    await expect(seller.getByRole("button", { name: "Uploading…" })).toHaveCount(0);
    await seller.getByRole("button", { name: "Submit payment slip" }).click();
    await expect(seller.getByText("A slip is waiting for review")).toBeVisible();
    await admin.goto("/admin/subscriptions");
    await admin.getByRole("button", { name: "Verify — activate 1 month" }).first().click();
    await expect(admin.getByText("No pending payments.")).toBeVisible();
  });

  await test.step("5. seller sets delivery and publishes a product with two in stock", async () => {
    await seller.goto("/vendor/delivery");
    await seller.getByLabel("Standard fee (LKR)").fill("300");
    await seller.getByRole("button", { name: "Save delivery fees" }).click();
    await expect(seller.getByText("Saved.")).toBeVisible();
    await seller.goto("/vendor/products/new");
    await seller.getByLabel("Name", { exact: true }).fill(PRODUCT);
    await seller.getByLabel("Description").fill("A made-up lamp for the demo journey.");
    await seller.getByLabel("Category").selectOption({ label: "Glow & LED" });
    await seller.locator("#price").fill("2000");
    await seller.getByLabel("Visibility").selectOption("ACTIVE");
    await seller.getByLabel("Stock").fill("2");
    await seller.getByRole("button", { name: "Create product" }).click();
    await expect(seller).toHaveURL(/\/vendor\/products$/);
  });

  await test.step("6–8. customer registers, searches and fills the cart", async () => {
    await signUp(buyer, BUYER, "/shop");
    await addToCart(buyer);
    await buyer.goto("/cart");
    await expect(buyer.getByText(PRODUCT)).toBeVisible();
  });

  await test.step("9. the same cash order sent from two tabs at once is one order", async () => {
    const tab = await buyer.context().newPage();
    await fillCheckout(buyer, BUYER);
    await fillCheckout(tab, BUYER);
    await expect(buyer.getByText("LKR 2,300.00").first()).toBeVisible();
    await Promise.all([place(buyer), place(tab)]);
    await expect(buyer).toHaveURL(/placed=1$/);
    await expect(tab).toHaveURL(buyer.url());
    await tab.close();
    order = new URL(buyer.url()).pathname;
    await expect(buyer.getByText("LKR 2,300.00").first()).toBeVisible();
  });

  await test.step("12a. two customers want the last one: only one gets it", async () => {
    const rivals = [await open(browser), await open(browser)];
    for (const [i, page] of rivals.entries()) {
      await addToCart(page);
      await fillCheckout(page, { name: `Rival ${i}`, phone: `07${i}${run}` });
    }
    await Promise.all(rivals.map(place));
    const won = async () => rivals.filter((p) => p.url().includes("placed=1")).length;
    await expect.poll(won).toBe(1);
    const loser = rivals.find((p) => !p.url().includes("placed=1"))!;
    await expect(loser.getByRole("alert").first()).toBeVisible();
    await loser.waitForTimeout(1500);
    expect(await won()).toBe(1);
    await seller.goto("/vendor/products");
    await seller.getByRole("link", { name: PRODUCT }).click();
    await expect(seller.getByLabel("Stock")).toHaveValue("0");
    for (const p of rivals) await p.context().close();
  });

  const number = () => order.split("/").pop()!;
  await test.step("10. seller confirms, ships, delivers and records the cash", async () => {
    await seller.goto("/vendor/orders");
    await seller.getByRole("link", { name: new RegExp(number()) }).click();
    await seller.getByRole("button", { name: "Confirm order" }).click();
    await seller.getByLabel("Courier").fill("Demo Courier");
    await seller.getByLabel("Who collects the cash?").selectOption("VENDOR");
    await seller.getByRole("button", { name: "Mark shipped" }).click();
    await seller.getByRole("button", { name: "Mark delivered" }).click();
    await seller.getByLabel("Cash received (LKR)").fill("2300");
    await seller.getByRole("button", { name: "Record cash received" }).click();
    await expect(seller.getByText("Received by the shop")).toBeVisible();
    await seller.goto("/vendor/finance");
    await expect(seller.getByText("The shop owes acyncravers.lk LKR 100.00")).toBeVisible(); // 5% of 2,000
  });

  await test.step("11. admin sees the order and matching books", async () => {
    await admin.goto(`/admin${order}`);
    await expect(admin.getByRole("heading", { name: number() })).toBeVisible();
    await expect(admin.getByText("LKR 2,300.00").first()).toBeVisible();
    await admin.goto("/admin/finance");
    // The seed leaves one delivered order without its cash recorded, for the admin to chase. Nothing else is open.
    await expect(admin.getByText("To check (1)")).toBeVisible();
    await expect(admin.getByText(/differs? from|More commission|More coupon|Refunds exceed|money is left/)).toHaveCount(0);
  });

  await test.step("11b. admin cancels the other order, and its stock comes back", async () => {
    await admin.goto("/admin/orders");
    await admin.getByRole("link", { name: /ACR-/ }).first().click();
    await expect(admin).toHaveURL(/\/admin\/orders\/ACR-/);
    await expect(admin.getByText(/Rival \d/).first()).toBeVisible();
    await admin.getByText("Cancel this part", { exact: true }).click();
    await admin.getByLabel("Reason (customer and shop see this)").fill("Demo cancellation");
    await admin.getByRole("button", { name: "Cancel part" }).click();
    await expect(admin.getByText(/Admin actions/)).toBeVisible();
    await seller.goto("/vendor/products");
    await seller.getByRole("link", { name: PRODUCT }).click();
    await expect(seller.getByLabel("Stock")).toHaveValue("1");
  });

  await test.step("12b. nobody reaches what isn't theirs", async () => {
    for (const path of ["/admin", "/admin/orders", "/vendor"]) {
      await buyer.goto(path);
      await expect(buyer, path).toHaveURL(/\/forbidden$/);
    }
    await seller.goto("/admin/finance");
    await expect(seller).toHaveURL(/\/forbidden$/);
    expect((await buyer.request.get("/admin/finance/export?report=orders")).url()).toContain("/forbidden");

    const other = await open(browser);
    await other.goto("/admin");
    await expect(other).toHaveURL(/\/sign-in/);
    await other.goto(order);
    await notFound(other); // a stranger with the link
    await seller.goto("/vendor/orders");
    const sellerOrder = await seller.getByRole("link", { name: new RegExp(number()) }).getAttribute("href");
    await signIn(other, at("seller-lumen"), "/vendor");
    await other.goto(sellerOrder!);
    await notFound(other); // another shop
    await other.context().close();
  });

  await test.step("12c. after sign-out the next person sees nothing", async () => {
    await buyer.goto(order);
    await expect(buyer.getByText(/5 Example Road/)).toBeVisible();
    await buyer.getByRole("button", { name: "Sign out" }).click();
    await expect(buyer.getByRole("link", { name: "Sign in" }).first()).toBeVisible();
    await buyer.goBack();
    await expect(buyer.getByText(/5 Example Road/)).toHaveCount(0);
    await buyer.goto(order);
    await notFound(buyer);
    await signIn(buyer, at("customer-one"), "/orders");
    await expect(buyer.getByText(number())).toHaveCount(0);
    await buyer.goto(order);
    await notFound(buyer);
  });

  await test.step("the demo fits a phone", async () => {
    await buyer.setViewportSize({ width: 390, height: 844 });
    for (const path of ["/", "/shop", "/shop/lumen-lab-demo", "/shop/lumen-lab-demo/led-finger-gloves", "/orders"]) {
      await buyer.goto(path);
      expect(await buyer.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(390);
    }
  });
});
