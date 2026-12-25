import { expect, test } from "@playwright/test";
import { company, listing, person, sql } from "./support/local";

test("a supplier outside China lists a machine and is found by country", async ({
  page,
}) => {
  const owner = await person("abroad", { name: "Berta Abroad", country: "DE" });
  const supplier = company("Abroad", [owner]);
  const machine = listing(supplier.id, "Abroad");
  sql(
    `update public.organizations set country_code = 'DE' where id = '${supplier.id}'`,
  );
  sql(
    `update public.listings set country_code = 'DE' where id = '${machine.id}'`,
  );

  const found = page
    .getByRole("main")
    .getByRole("link", { name: machine.title });
  await page.goto(
    `/machines?q=${encodeURIComponent(`${machine.title} Germany`)}`,
  );
  await expect(found.first()).toBeVisible();
  await page.goto(
    `/machines?q=${encodeURIComponent(`${machine.title} China`)}`,
  );
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(found).toHaveCount(0);

  // A new listing starts with the country of the company, a new company with none.
  await owner.signIn(page.context());
  await page.goto("/supplier/listings/new?tab=price");
  await expect(page.locator("[name=country_code]")).toHaveValue("DE");
  await page.goto("/supplier/onboarding");
  await expect(page.locator("[name=country_code]:visible")).toHaveValue("");
});
