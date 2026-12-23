import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { company, listing, person, sql } from "./support/local";

const count = (organization: string) =>
  Number(
    sql(
      `select count(*) from public.listings where organization_id = '${organization}'`,
    ),
  );

async function fill(page: Page, title: string) {
  await page.locator("[name=title]:visible").fill(title);
  await page.locator("[name=category_id]:visible").selectOption({ index: 1 });
  await page.locator("[name=condition]:visible").selectOption("new");
  await page.locator("[name=description]:visible").fill("Typed text.");
}
const save = (page: Page) =>
  page.getByRole("button", { name: "Save draft" }).click();
const saveAnyway = (page: Page) =>
  page.getByRole("button", { name: "Save anyway" });
const saved = /\/listings\/[0-9a-f-]{36}$/;

test("a supplier is warned before adding a product they already have", async ({
  page,
  browser,
}) => {
  const [seller, other] = await Promise.all([
    person("again", { name: "Ada Again", country: "CN" }),
    person("rival", { name: "Ria Rival", country: "CN" }),
  ]);
  const own = company("Again", [seller]);
  const rival = company("Rival", [other]);
  const first = listing(own.id, "Press");
  const second = listing(own.id, "Drill", "draft");
  await seller.signIn(page.context());

  await page.goto("/supplier/listings/new");
  // Capitals, spaces and punctuation make no difference.
  await fill(page, `  ${first.title.toUpperCase().replace(/ /g, " - ")}!`);
  await save(page);
  const warning = page
    .getByRole("alert")
    .filter({ hasText: "You already have this product" });
  await expect(warning).toBeVisible();
  await expect(warning.getByRole("link")).toHaveAttribute(
    "href",
    `/supplier/listings/${first.id}`,
  );
  expect(count(own.id)).toBe(2);
  // Nothing typed is lost.
  await expect(page.locator("[name=description]:visible")).toHaveValue(
    "Typed text.",
  );
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  // "Save anyway" is an answer about the product that was shown, not about another.
  await page.locator("[name=title]:visible").fill(second.title);
  await saveAnyway(page).click();
  await expect(warning.getByRole("link")).toHaveAttribute(
    "href",
    `/supplier/listings/${second.id}`,
  );
  expect(count(own.id)).toBe(2);
  // The Enter key does not skip the warning.
  await page.locator("[name=title]:visible").press("Enter");
  await expect(warning).toBeVisible();
  expect(count(own.id)).toBe(2);
  await saveAnyway(page).click();
  await page.waitForURL(saved);
  expect(count(own.id)).toBe(3);

  // Another supplier may sell the same machine and hears nothing about it.
  const rivalPage = await (await browser.newContext()).newPage();
  await other.signIn(rivalPage.context());
  await rivalPage.goto("/supplier/listings/new");
  await fill(rivalPage, first.title);
  await save(rivalPage);
  await rivalPage.waitForURL(saved);
  expect(count(rival.id)).toBe(1);
});

test("an administrator is warned for the supplier they chose", async ({
  page,
}) => {
  const admin = await person("againadmin", { admin: "with code" });
  const owner = company("Owner", []);
  const other = company("Other", []);
  const machine = listing(owner.id, "Mill");
  sql(
    `update public.listings set manufacturer = 'Juki', model = 'RS-2' where id = '${machine.id}'`,
  );
  await admin.signIn(page.context());

  // The same make and model under another title.
  const start = async (supplier: string) => {
    await page.goto(`/admin/listings/new?supplier=${supplier}`);
    await fill(page, "E2E Probe Other title");
    await page.locator("[name=manufacturer]:visible").fill("JUKI");
    await page.locator("[name=model]:visible").fill("rs 2");
    await save(page);
  };
  await start(owner.id);
  await expect(
    page.getByText(`${owner.name} already has this product`),
  ).toBeVisible();
  expect(count(owner.id)).toBe(1);
  await saveAnyway(page).click();
  await page.waitForURL(saved);
  expect(count(owner.id)).toBe(2);
  await start(other.id);
  await page.waitForURL(saved);
  expect(count(other.id)).toBe(1);
});
