import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { company, listing, person, sql } from "./support/local";

const pastedTable = `
<h2>Double Side Projection AOI M400</h2>
<table>
  <tr><th>Specification</th><th>Value</th></tr>
  <tr><td colspan="2"><b>Optics</b></td></tr>
  <tr><td>Camera</td><td>12-megapixel <script>window.hacked = 1</script>camera</td></tr>
  <tr><td>Lens</td><td><img src=x onerror="window.hacked = 1">Telecentric<br>Fixed</td></tr>
  <tr><td colspan="2">Power</td></tr>
  <tr><td rowspan="2">Supply</td><td>AC220V</td></tr>
  <tr><td>50 &lt; 60Hz</td></tr>
</table>`;

test("an administrator pastes features and an HTML table, and buyers see both", async ({
  page,
}) => {
  const admin = await person("editor", { admin: "with code" });
  const machine = listing(company("Editor", []).id, "Mounter");
  sql(
    `update public.listings set specifications = '[{"label":"Old","value":"Row"}]' where id = '${machine.id}'`,
  );
  await admin.signIn(page.context());
  await page.goto(`/admin/listings/${machine.id}`);
  const tab = (name: string) => page.getByRole("tab", { name });
  const save = page.getByRole("button", { name: "Save details" });

  await tab("Features").click();
  await page
    .getByLabel("Features")
    .and(page.locator("textarea"))
    .fill("• Advanced Inspection. Finds lifted leads.\n\n- Line balancing\n");

  await tab("Specifications").click();
  await expect(page.getByLabel("Specification 1")).toHaveValue("Old");
  await page.getByRole("button", { name: "Edit HTML" }).click();
  const html = page.getByLabel("HTML of section 1");
  await expect(html).toHaveValue(/<td>Old<\/td>/);

  // A sentence is refused with a reason, and nothing is lost.
  await html.fill("Weight: 7 kg\nYou can explore the full documentation.");
  await page.getByRole("button", { name: "Apply to this section" }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "You can explore" }),
  ).toBeVisible();
  await expect(html).toHaveValue(/Weight: 7 kg/);

  // Saving waits for the open HTML, also from another tab.
  await html.fill(pastedTable);
  await tab("General").click();
  await save.click();
  await expect(html).toBeVisible();
  expect(
    sql(`select features from public.listings where id = '${machine.id}'`),
  ).toBe("");

  await page.getByRole("button", { name: "Apply to this section" }).click();
  await expect(page.getByLabel("Name of section 1")).toHaveValue("Optics");
  await expect(page.getByLabel("Name of section 2")).toHaveValue("Power");
  const power = page.getByRole("group", { name: "Specifications, Power" });
  await power.getByRole("button", { name: "Add row" }).click();
  await page.keyboard.type("Weight");
  await page.keyboard.press("Tab");
  await page.keyboard.type("1300 kg");
  await power.getByRole("button", { name: "Move Weight up" }).click();
  await save.click();
  await expect(page.getByText("Listing saved.")).toBeVisible();

  const saved = JSON.parse(
    sql(
      `select specifications from public.listings where id = '${machine.id}'`,
    ),
  );
  expect(saved).toEqual([
    { section: "Optics", label: "Camera", value: "12-megapixel camera" },
    { section: "Optics", label: "Lens", value: "Telecentric; Fixed" },
    { section: "Power", label: "Supply", value: "AC220V" },
    { section: "Power", label: "Weight", value: "1300 kg" },
    { section: "Power", label: "Supply", value: "50 < 60Hz" },
  ]);

  await page.goto(`/machines/${machine.slug}`);
  const details = page.getByRole("tablist", { name: "Product details" });
  const open = (name: string) =>
    details.getByRole("tab", { name, exact: true }).click();
  await open("Specifications");
  const optics = page.getByRole("table", { name: "Optics" });
  await expect(optics.getByRole("row", { name: /Camera/ })).toContainText(
    "12-megapixel camera",
  );
  await open("Features");
  await expect(optics).toBeHidden();
  await expect(
    page.getByRole("listitem").filter({ hasText: /^Line balancing$/ }),
  ).toBeVisible();
  await expect(
    page
      .getByRole("listitem")
      .filter({ hasText: /^Advanced Inspection\. Finds lifted leads\.$/ }),
  ).toBeVisible();
  await open("Shipping");
  await expect(
    page.getByText("The supplier gives the shipping cost"),
  ).toBeVisible();
  await open("Supplier information");
  await expect(
    page.getByRole("link", { name: "View supplier profile" }),
  ).toBeVisible();
  // The address remembers the tab.
  await page.reload();
  await expect(
    page.getByRole("link", { name: "View supplier profile" }),
  ).toBeVisible();
  expect(await page.evaluate(() => "hacked" in window)).toBe(false);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test("the editor tabs work by keyboard and open the tab with a missing field", async ({
  page,
}) => {
  const owner = await person("tabs", { name: "Tina Tabs", country: "CN" });
  const supplier = company("Tabs", [owner]);
  const draft = listing(supplier.id, "Tabbed", "draft");
  await owner.signIn(page.context());
  await page.goto(`/supplier/listings/${draft.id}`);
  const tab = (name: string) => page.getByRole("tab", { name });
  await page.getByLabel("Title").fill("");
  await tab("General").focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(tab("Specifications")).toBeFocused();
  await expect(tab("Specifications")).toHaveAttribute("aria-selected", "true");
  await expect(page).toHaveURL(/tab=specifications/);

  // Copied from a spreadsheet: a tab between the cells.
  await page.getByRole("button", { name: "Edit HTML" }).click();
  await page
    .getByLabel(/^HTML of/)
    .fill("Parameter\tValue\nSpeed\t230 ms\nRange: 3 to 5 mm");
  await page.getByRole("button", { name: "Apply to this section" }).click();
  await expect(page.getByLabel("Value 2")).toHaveValue("3 to 5 mm");

  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByLabel("Title")).toBeFocused();
  await expect(tab("General")).toHaveAttribute("aria-selected", "true");
  await page.getByLabel("Title").fill("Tabbed again");
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect
    .poll(() =>
      sql(
        `select title || ':' || jsonb_array_length(specifications) from public.listings where id = '${draft.id}'`,
      ),
    )
    .toBe("Tabbed again:2");
});

test("the same product of several suppliers gets its own readable address", async ({
  page,
  browser,
}) => {
  const [admin, seller] = await Promise.all([
    person("twins", { admin: "with code" }),
    person("twinseller", { name: "Tom Twin", country: "CN" }),
  ]);
  const first = listing(company("One", []).id, "Twin");
  const second = company("Two", []);
  const third = company("Three", [seller]);
  await admin.signIn(page.context());
  const shop = await (await browser.newContext()).newPage();
  await seller.signIn(shop.context());

  // Saves a product with the title of the first one and returns its address.
  const add = async (target: typeof page, path: string, address?: string) => {
    await target.goto(path);
    await target.locator("[name=title]:visible").fill(first.title);
    await target
      .locator("[name=category_id]:visible")
      .selectOption({ index: 1 });
    await target.locator("[name=condition]:visible").selectOption("new");
    await target
      .locator("[name=description]:visible")
      .fill("The same machine.");
    // With an address, or an empty one: the caller looks at what happens.
    if (address !== undefined) {
      await target.getByRole("tab", { name: "Links & search" }).click();
      await target.locator("[name=slug]:visible").fill(address);
    }
    await target.getByRole("button", { name: "Save draft" }).click();
    if (address !== undefined) return "";
    await target.waitForURL(/\/listings\/[0-9a-f-]{36}$/);
    return sql(
      `select slug from public.listings where id = '${target.url().split("/").pop()}'`,
    );
  };
  const form = `/admin/listings/new?supplier=${second.id}`;
  const start = (name: string) =>
    `${first.slug}-${name.toLowerCase().replace(/ /g, "-").slice(0, 30)}`;
  expect(await add(page, form)).toBe(start(second.name));
  expect(await add(shop, "/supplier/listings/new")).toBe(start(third.name));
  // Again from the same supplier: the last resort is a code.
  await add(page, form, "");
  await page.getByRole("button", { name: "Save anyway" }).click();
  await page.waitForURL(/\/listings\/[0-9a-f-]{36}$/);
  expect(
    sql(
      `select slug from public.listings where id = '${page.url().split("/").pop()}'`,
    ),
  ).toMatch(new RegExp(`^${first.slug}-[0-9a-f]{6}$`));
  // An address the administrator typed is never changed silently.
  await add(page, form, first.slug);
  await page.getByRole("button", { name: "Save anyway" }).click();
  await expect(
    page.getByText("This web address is already in use"),
  ).toBeVisible();
});
