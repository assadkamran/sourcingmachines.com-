import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import {
  article,
  company,
  listing,
  NO_DATABASE,
  order,
  PASSWORD,
  person,
  sell,
  sql,
} from "./support/local";

// Automatic accessibility rules, and no sideways scrolling, at two sizes.
async function check(page: Page, path: string) {
  for (const width of [1280, 360]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(path);
    await expect(page.locator("h1:visible")).toHaveCount(1);
    await expect(page.getByText(/^Loading/)).toHaveCount(0);
    const { violations } = await new AxeBuilder({ page })
      .withTags([
        "wcag2a",
        "wcag2aa",
        "wcag21a",
        "wcag21aa",
        "wcag22aa",
        "best-practice",
      ])
      .analyze();
    const found = violations.map(
      ({ id, nodes }) => `${id}: ${nodes[0].html.slice(0, 160)}`,
    );
    expect.soft(found, `${path} at ${width}px`).toEqual([]);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect
      .soft(overflow, `${path} at ${width}px is too wide`)
      .toBeLessThanOrEqual(0);
  }
}

const publicPages = {
  browse: [
    "/",
    "/machines",
    "/machines?q=nothing-like-this",
    "/machines/cnc-lathe",
    "/categories/cnc-metalworking",
  ],
  "suppliers and text": [
    "/suppliers",
    "/suppliers/greyheron-industrial",
    "/supplier/onboarding",
    "/supplier/claim",
    "/about",
    "/contact",
    "/privacy",
    "/no-such-page",
  ],
  "sign-in": [
    "/machines/cnc-lathe/request-quote",
    "/auth/sign-in",
    "/auth/sign-up",
    "/auth/forgot-password",
    "/auth/confirm",
  ],
};
for (const [group, paths] of Object.entries(publicPages))
  test(`accessibility and phone width: ${group}`, async ({ page }) => {
    for (const path of paths) await check(page, path);
  });

// A request with a quote on it, and everyone who can see it.
async function conversation() {
  const [seller, buyer] = await Promise.all([
    person("a11yseller", { name: "Ada Access" }),
    person("a11ybuyer", { name: "Bo Buyer" }),
  ]);
  const supplier = company("Supplier", [seller]);
  const machine = listing(supplier.id, "Router");
  const draft = listing(supplier.id, "Draft", "draft");
  sql(
    `insert into public.organization_links (organization_id, platform, url, wants_public) values ('${supplier.id}', 'website', 'https://supplier.example/', true)`,
  );
  await buyer.api.from("rfqs").insert({
    listing_id: machine.id,
    quantity: 1,
    destination_country: "DE",
    target_timeline: "Q1",
    message: "Hello",
  } as never);
  const rfq = sql(
    `select id from public.rfqs where listing_id = '${machine.id}'`,
  );
  await seller.api.from("rfq_messages").insert({
    rfq_id: rfq,
    kind: "quote",
    body: "Offer",
    price: 10,
    currency: "EUR",
    valid_until: "2099-01-01",
    lead_time: "now",
  } as never);
  return { seller, buyer, supplier, machine, draft, rfq };
}

test("accessibility and phone width: buyer", async ({ page }) => {
  const { buyer, machine, rfq } = await conversation();
  await buyer.signIn(page.context());
  for (const path of [
    "/account",
    "/account/notifications",
    "/auth/new-password",
    "/buyer/dashboard",
    "/buyer/rfqs",
    "/buyer/suppliers",
    `/buyer/rfqs/${rfq}`,
    `/machines/${machine.slug}/request-quote`,
  ])
    await check(page, path);
});

type Records = Awaited<ReturnType<typeof conversation>>;

const supplierPages: Record<string, (records: Records) => string[]> = {
  "supplier work": ({ draft, rfq }) => [
    "/supplier/dashboard",
    "/supplier/rfqs",
    `/supplier/rfqs/${rfq}`,
    "/supplier/listings",
    "/supplier/listings/new",
    `/supplier/listings/${draft.id}`,
    `/supplier/listings/${draft.id}?tab=specifications`,
  ],
  "supplier company": ({ supplier }) => [
    `/supplier/company/${supplier.id}`,
    `/supplier/company/${supplier.id}?tab=files`,
    `/supplier/company/${supplier.id}?tab=links`,
    `/supplier/company/${supplier.id}/preview`,
  ],
};
for (const [group, paths] of Object.entries(supplierPages))
  test(`accessibility and phone width: ${group}`, async ({ page }) => {
    const records = await conversation();
    await records.seller.signIn(page.context());
    for (const path of paths(records)) await check(page, path);
  });

test("accessibility and phone width: admin lists", async ({ page }) => {
  const [admin, newcomer] = await Promise.all([
    person("a11yadmin", { admin: "with code" }),
    person("a11ynew", { admin: "password only" }),
  ]);
  await newcomer.signIn(page.context());
  await check(page, "/admin/verify");
  await admin.signIn(page.context());
  for (const path of [
    "/admin",
    "/admin/analytics",
    "/admin/listings",
    "/admin/suppliers",
    "/admin/categories",
    "/admin/rfqs",
    "/admin/accounts",
    "/admin/audit",
  ])
    await check(page, path);
});

const adminPages: Record<string, (records: Records) => string[]> = {
  "admin listings": ({ draft, rfq }) => [
    `/admin/listings/${draft.id}`,
    `/admin/listings/${draft.id}?tab=specifications`,
    `/admin/listings/${draft.id}?tab=photos`,
    `/admin/listings/${draft.id}?tab=owner`,
    `/admin/rfqs/${rfq}`,
    "/admin/listings/new",
    "/admin/categories/new",
  ],
  "admin suppliers": ({ supplier }) => [
    `/admin/suppliers/${supplier.id}`,
    `/admin/suppliers/${supplier.id}?tab=application`,
    `/admin/suppliers/${supplier.id}?tab=requests`,
    `/admin/suppliers/${supplier.id}?tab=people`,
    "/admin/suppliers/settings",
  ],
};
for (const [group, paths] of Object.entries(adminPages))
  test(`accessibility and phone width: ${group}`, async ({ page }) => {
    const [records, admin] = await Promise.all([
      conversation(),
      person("a11yrecords", { admin: "with code" }),
    ]);
    await admin.signIn(page.context());
    for (const path of paths(records)) await check(page, path);
  });

test("the quote form works with the keyboard alone and announces errors", async ({
  page,
}) => {
  const buyer = await person("keyboard", { name: "Kai Keys" });
  const machine = listing(company("Supplier", []).id, "Keyboard");
  await buyer.signIn(page.context());
  await page.goto(`/machines/${machine.slug}/request-quote`);
  await page.getByLabel("Quantity").focus();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await page.keyboard.type("By June");
  await page.keyboard.press("Tab");
  await page.keyboard.type("   ");
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("button", { name: "Send request" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("alert").filter({ hasText: "Write a message" }),
  ).toBeVisible();
  await expect(page.getByLabel("When do you need it?")).toHaveValue("By June");
});

test("typed text survives a lost connection and an expired session", async ({
  page,
}) => {
  const buyer = await person("unlucky", { name: "Una Unlucky" });
  const machine = listing(company("Supplier", []).id, "Grinder");
  await buyer.signIn(page.context());
  await page.goto(`/machines/${machine.slug}/request-quote`);
  await page.getByLabel("When do you need it?").fill("Q4");
  await page.getByLabel("Message to the supplier").fill("A long message");
  const send = page.getByRole("button", { name: "Send request" });

  await page.route("**/request-quote", (route) =>
    route.request().method() === "POST" ? route.abort() : route.continue(),
  );
  await send.click();
  await expect(page.getByText("The server did not answer")).toBeVisible();
  await page.unroute("**/request-quote");

  const cookies = await page.context().cookies();
  await page.context().clearCookies();
  await send.click();
  await expect(
    page.getByText("You are signed out, so nothing was sent"),
  ).toBeVisible();
  await expect(page.getByLabel("Message to the supplier")).toHaveValue(
    "A long message",
  );
  await page.context().addCookies(cookies);
  await send.click();
  await expect(page.getByText("Request sent to")).toBeVisible();
});

test("without a database every page explains itself, and nobody looks signed out", async ({
  page,
}) => {
  const buyer = await person("outage", { name: "Oda Outage" });
  await buyer.signIn(page.context());
  for (const path of [
    "/machines",
    "/machines/cnc-lathe",
    "/machines/cnc-lathe/request-quote",
    "/account",
    "/buyer/dashboard",
    "/buyer/rfqs",
    "/buyer/suppliers",
    "/supplier/listings",
    "/admin",
  ]) {
    await page.goto(NO_DATABASE + path);
    await expect(
      page.getByRole("heading", { name: "This page did not load" }),
      path,
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
    expect(page.url()).toBe(NO_DATABASE + path);
  }
  await page.goto(`${NO_DATABASE}/about`);
  await expect(
    page.getByRole("heading", { level: 1, name: /marketplace for machinery/ }),
  ).toBeVisible();
  await page.context().clearCookies();
  await page.goto(`${NO_DATABASE}/auth/sign-in`);
  await expect(
    page.getByRole("heading", { name: /Sign in|did not load/ }),
  ).toBeVisible();
});

test("sign-in attempts are limited per visitor and address", async ({
  browser,
}) => {
  const buyer = await person("guessed", { name: "Gus Guessed" });
  const from = (ip: string) =>
    browser.newContext({ extraHTTPHeaders: { "x-forwarded-for": ip } });
  const attempt = async (page: Page, password: string) => {
    await page.getByLabel("Email").fill(buyer.email);
    await page.getByLabel("Password").fill(password);
    const answer = page.waitForResponse((r) => r.request().method() === "POST");
    await page
      .getByRole("main")
      .getByRole("button", { name: "Sign in" })
      .click();
    await answer;
  };
  const page = await (await from("203.0.113.7")).newPage();
  await page.goto("/auth/sign-in");
  for (let i = 0; i < 10; i++) {
    await attempt(page, `wrong-${i}`);
    await expect(
      page.getByText("email address or password is wrong"),
    ).toBeVisible();
  }
  await attempt(page, "wrong-again");
  await expect(page.getByText("Too many attempts")).toBeVisible();
  // The owner of the address can still sign in from elsewhere.
  const other = await (await from("203.0.113.8")).newPage();
  await other.goto("/auth/sign-in");
  await other.getByLabel("Email").fill(buyer.email);
  await other.getByLabel("Password").fill(PASSWORD);
  await other
    .getByRole("main")
    .getByRole("button", { name: "Sign in" })
    .click();
  await other.waitForURL("**/buyer/dashboard");
});

test("security headers are set and the site cannot be framed", async ({
  request,
}) => {
  for (const path of ["/", "/auth/sign-in", "/machines/cnc-lathe"]) {
    const headers = (await request.get(path)).headers();
    expect(headers["content-security-policy"]).toContain(
      "frame-ancestors 'none'",
    );
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["referrer-policy"]).toBeTruthy();
    expect(headers["x-powered-by"]).toBeUndefined();
  }
});

test("accessibility and phone width: articles", async ({ page }) => {
  const admin = await person("a11yarticles", { admin: "with code" });
  const guide = article("Guide");
  await admin.signIn(page.context());
  for (const path of [
    "/insights",
    `/insights/${guide.slug}`,
    "/admin/articles",
    `/admin/articles/${guide.id}`,
    `/admin/articles/${guide.id}?tab=details`,
    `/admin/articles/${guide.id}?tab=search`,
    `/admin/articles/${guide.id}/preview`,
  ])
    await check(page, path);
});

test("accessibility and phone width: buying", async ({ page }) => {
  const buyer = await person("a11yorders", { name: "Bo Buyer" });
  const machine = listing(company("Shop", []).id, "For sale");
  sell(machine.id);
  const id = await order(buyer, machine.id);
  await buyer.signIn(page.context());
  for (const path of [
    `/machines/${machine.slug}`,
    `/checkout/${machine.slug}`,
    `/checkout/pay/${id}`,
    "/buyer/orders",
    `/buyer/orders/${id}`,
  ])
    await check(page, path);
});

test("accessibility and phone width: admin orders", async ({ page }) => {
  const [admin, buyer] = await Promise.all([
    person("a11yseller2", { admin: "with code" }),
    person("a11yorders2", { name: "Bo Buyer" }),
  ]);
  const machine = listing(company("Shop", []).id, "For sale");
  sell(machine.id);
  const id = await order(buyer, machine.id);
  sql(
    `update public.orders set status = 'paid', paid_at = now(), attention = 'Check this.' where id = '${id}'`,
  );
  await admin.signIn(page.context());
  for (const path of [
    "/admin/orders",
    `/admin/orders/${id}`,
    `/admin/listings/${machine.id}?tab=selling`,
  ])
    await check(page, path);
});
