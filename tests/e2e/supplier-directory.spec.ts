import { expect, test } from "@playwright/test";
import { company, listing, NO_DATABASE, slugOf, sql } from "./support/local";

// "Aa" sorts before the companies of other tests, so these are on the first page.

test("the supplier directory shows approved suppliers and what they offer", async ({
  page,
}) => {
  const shown = company("Aa Shown", []);
  const empty = company("Aa Empty", []);
  const pending = company("Aa Pending", [], "pending");
  sql(
    `update public.organizations set is_demo = true where id = '${empty.id}'`,
  );
  listing(shown.id, "One");
  listing(shown.id, "Two");
  listing(shown.id, "Secret", "draft");

  await page.goto("/");
  await page
    .getByRole("navigation", { name: "Footer" })
    .getByRole("link", { name: "Browse suppliers" })
    .click();
  await page.waitForURL("**/suppliers");
  const card = (name: string) =>
    page.getByRole("listitem").filter({ hasText: name });
  // A draft is not counted.
  await expect(card(shown.name)).toContainText("2 machines");
  await expect(card(empty.name)).toContainText("No machines listed yet");
  await expect(page.getByText(pending.name)).toHaveCount(0);
  await expect(card(empty.name)).toContainText("Demo supplier");
  await expect(card(shown.name)).not.toContainText("Demo supplier");

  await page.getByRole("link", { name: shown.name }).click();
  await page.waitForURL(`**/suppliers/${slugOf(shown.name)}`);
  await page
    .getByRole("navigation", { name: "Breadcrumb" })
    .getByRole("link", { name: "Suppliers" })
    .click();
  await page.waitForURL("**/suppliers");
});

test("the supplier directory answers for every address", async ({
  request,
  page,
}) => {
  const first = company("Aa First", []);
  expect((await request.get("/suppliers")).status()).toBe(200);
  const later = await request.get("/suppliers?page=2");
  expect(later.headers()["x-robots-tag"]).toBe("noindex, follow");
  // Past the end: the first page.
  await page.goto("/suppliers?page=900");
  await expect(page.getByRole("link", { name: first.name })).toBeVisible();
  expect((await request.get("/suppliers/no-such-supplier")).status()).toBe(404);
  await page.goto(`${NO_DATABASE}/suppliers`);
  await expect(page.getByRole("alert").first()).toBeVisible();
});
