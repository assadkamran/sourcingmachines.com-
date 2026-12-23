import { expect, test } from "@playwright/test";
import {
  company,
  listing,
  PASSWORD,
  person,
  slugOf,
  sql,
  testTitle,
} from "./support/local";

test("an admin makes a company, and its owner claims it with everything in it", async ({
  page,
  browser,
}) => {
  const [admin, owner, stranger] = await Promise.all([
    person("inviter", { admin: "with code" }),
    person("claimer", { name: "Cleo Claimer", country: "CN" }),
    person("stranger", { name: "Sam Stranger" }),
  ]);
  const supplier = company("Prepared", []);
  const machine = listing(supplier.id, "Prepared machine");
  await admin.signIn(page.context());
  await page.goto(`/admin/suppliers/${supplier.id}?tab=people`);
  const panel = page.locator("section", {
    has: page.getByRole("heading", { name: "Invite the owner" }),
  });
  await panel.getByLabel("Owner's email").fill(owner.email);
  await panel.getByLabel("Reason", { exact: true }).fill("Agreed by phone");
  await panel.getByRole("button", { name: "Make claim link" }).click();
  const link = await panel.getByLabel("Link to copy").inputValue();
  expect(link).toMatch(
    /^http:\/\/127\.0\.0\.1:3410\/supplier\/claim#[0-9a-f]{64}$/,
  );
  await expect(panel.getByText(`Open link for ${owner.email}`)).toBeVisible();
  await page.reload();
  await expect(panel.getByText(`Open link for ${owner.email}`)).toBeVisible();
  await expect(panel.getByLabel("Link to copy")).toHaveCount(0);

  // Somebody else who got hold of the link.
  const other = await (await browser.newContext()).newPage();
  await stranger.signIn(other.context());
  await other.goto(link);
  await other.getByRole("button", { name: "Take over company" }).click();
  await expect(other.getByText("This claim code does not work")).toBeVisible();

  // The invited person, not signed in yet. The code must never reach the server.
  const desk = await (await browser.newContext()).newPage();
  const code = link.split("#")[1];
  const leaks: string[] = [];
  desk.on("request", (request) => {
    const isClaim =
      request.method() === "POST" && request.url().endsWith("/supplier/claim");
    if (
      request.url().split("#")[0].includes(code) ||
      (!isClaim && request.postData()?.includes(code))
    )
      leaks.push(request.url());
  });
  await desk.goto(link);
  await desk
    .getByRole("main")
    .getByRole("link", { name: "Sign in", exact: true })
    .click();
  await desk.getByLabel("Email").fill(owner.email);
  await desk.getByLabel("Password").fill(PASSWORD);
  await desk.getByRole("main").getByRole("button", { name: "Sign in" }).click();
  await desk.waitForURL("**/supplier/claim");
  await expect(desk.getByLabel("Claim code")).toHaveValue(code);
  await desk.getByRole("button", { name: "Take over company" }).click();
  await desk.waitForURL(`**/supplier/company/${supplier.id}`);
  expect(leaks).toEqual([]);
  await desk.goto("/supplier/listings");
  await expect(desk.getByText(machine.title)).toBeVisible();
  expect(
    sql(
      `select string_agg(action, ',' order by id) from public.admin_audit_events where entity_id = '${supplier.id}' and action like '%o%ed'`,
    ),
  ).toContain("owner_invited,company_claimed");

  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Invite the owner" }),
  ).toHaveCount(0);
  await expect(page.getByText("Company claimed: owner")).toBeVisible();
});

test("a cancelled claim link stops working", async ({ page, browser }) => {
  const [admin, owner] = await Promise.all([
    person("canceller", { admin: "with code" }),
    person("late", { name: "Lara Late" }),
  ]);
  const supplier = company("Cancelled", []);
  await admin.signIn(page.context());
  await page.goto(`/admin/suppliers/${supplier.id}?tab=people`);
  await page.getByLabel("Owner's email").fill(owner.email);
  await page
    .locator("form", { has: page.getByLabel("Owner's email") })
    .getByLabel("Reason")
    .fill("Test");
  await page.getByRole("button", { name: "Make claim link" }).click();
  const link = await page.getByLabel("Link to copy").inputValue();
  await page.getByLabel("Reason for cancelling").fill("Wrong person");
  await page.getByRole("button", { name: "Cancel link" }).click();
  await expect(page.getByText("Reason: Wrong person")).toBeVisible();

  const desk = await (await browser.newContext()).newPage();
  await owner.signIn(desk.context());
  await desk.goto("/supplier/claim");
  await desk.getByLabel("Claim code").fill("not a code");
  await desk.getByRole("button", { name: "Take over company" }).click();
  await expect(desk.getByText("Enter the claim code")).toBeVisible();
  // Pasting the whole link works as well as opening it.
  await desk.getByLabel("Claim code").fill(link);
  await desk.getByRole("button", { name: "Take over company" }).click();
  await expect(desk.getByText("This claim code does not work")).toBeVisible();
});

test("a changed address redirects once, and only to a public page", async ({
  page,
  request,
}) => {
  const admin = await person("renamer", { admin: "with code" });
  const supplier = company("Addresses", []);
  const machine = listing(supplier.id, "Renamed");
  const [second, third] = [
    slugOf(testTitle("Second")),
    slugOf(testTitle("Third")),
  ];
  const visit = (path: string) => request.get(path, { maxRedirects: 0 });
  await admin.signIn(page.context());
  await page.goto(`/admin/listings/${machine.id}?tab=links`);
  for (const slug of [second, third]) {
    await page.locator("[name=slug]:visible").fill(slug);
    await page.getByRole("button", { name: "Save details" }).click();
    await expect
      .poll(() =>
        sql(`select slug from public.listings where id = '${machine.id}'`),
      )
      .toBe(slug);
  }

  for (const old of [machine.slug, second]) {
    const response = await visit(`/machines/${old}?utm_source=x`);
    expect(response.status()).toBe(301);
    expect(response.headers().location).toMatch(
      new RegExp(`/machines/${third}\\?utm_source=x$`),
    );
  }
  expect(
    (await visit(`/machines/${machine.slug}/request-quote`)).headers().location,
  ).toMatch(new RegExp(`/machines/${third}/request-quote$`));
  expect((await visit(`/machines/${third}`)).status()).toBe(200);
  expect((await visit("/machines/never-existed")).status()).toBe(404);

  sql(
    `update public.organizations set status = 'suspended' where id = '${supplier.id}'`,
  );
  const hidden = await visit(`/machines/${machine.slug}`);
  expect(hidden.status()).toBe(404);
  expect(await hidden.text()).not.toContain(third);
});

test("a supplier page shows when the company was approved, a demo page does not", async ({
  page,
}) => {
  const supplier = company("Dated", []);
  await page.goto(`/suppliers/${slugOf(supplier.name)}`);
  await expect(page.getByText("Joined SourcingMachines on")).toBeVisible();
  await page.goto("/suppliers/greyheron-industrial");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByText("Joined SourcingMachines")).toHaveCount(0);
});

test("missing and changed addresses also work behind the public HTTPS proxy", async ({
  request,
}) => {
  const supplier = company("Proxied", []);
  const machine = listing(supplier.id, "Proxied");
  const renamed = slugOf(testTitle("Proxied new"));
  sql(
    `update public.listings set slug = '${renamed}' where id = '${machine.id}'`,
  );
  const visit = (path: string) =>
    request.get(path, {
      maxRedirects: 0,
      headers: {
        host: "sourcingmachines.com",
        "x-forwarded-host": "sourcingmachines.com",
        "x-forwarded-proto": "https",
      },
    });
  for (const path of [
    "/machines/no-such",
    "/categories/no-such",
    "/suppliers/no-such",
  ]) {
    const response = await visit(path);
    expect(response.status(), path).toBe(404);
    expect(await response.text()).toContain("Page not found");
  }
  const moved = await visit(`/machines/${machine.slug}`);
  expect(moved.status()).toBe(301);
  // Never the server's private address.
  expect(moved.headers().location).toMatch(
    new RegExp(`^(https://sourcingmachines\\.com)?/machines/${renamed}$`),
  );
});
