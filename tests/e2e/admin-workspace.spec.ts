import { expect, test } from "@playwright/test";
import { company, listing, person, sql } from "./support/local";

test("the overview shows real figures, what is waiting and what happened", async ({
  page,
}) => {
  const admin = await person("overview", { admin: "with code" });
  const supplier = company("Waiting supplier", [], "pending");
  const machine = listing(company("Busy", []).id, "Waiting", "submitted");
  // The longest wait comes first, so these two are on the list whatever else runs.
  sql(`alter table public.organizations disable trigger set_updated_at;
    update public.organizations set updated_at = '2020-01-01' where id = '${supplier.id}';
    alter table public.organizations enable trigger set_updated_at;`);
  sql(`alter table public.listings disable trigger set_updated_at;
    update public.listings set updated_at = '2020-01-02' where id = '${machine.id}';
    alter table public.listings enable trigger set_updated_at;`);
  await admin.signIn(page.context());
  await page.goto("/admin");
  const main = page.getByRole("main");
  await expect(main.getByText(/^\d+$/)).toHaveCount(5);
  const waiting = page.locator("section", {
    has: page.getByRole("heading", { name: "Needs attention" }),
  });
  await expect(waiting.getByRole("listitem").first()).toContainText(
    supplier.name,
  );
  await waiting.getByRole("link", { name: machine.title }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: machine.title }),
  ).toBeVisible();
  const nav = page.getByRole("navigation", { name: "Admin" });
  await expect(nav.getByRole("link", { name: "Listings" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(page.getByRole("banner").getByText(admin.email)).toBeVisible();
});

test("lists are searched and filtered, and odd input is plain text", async ({
  page,
}) => {
  const [admin, owner] = await Promise.all([
    person("filters", { admin: "with code" }),
    person("found", { name: "Fay Found" }),
  ]);
  const supplier = company("Findable", [owner]);
  const machine = listing(supplier.id, "Needle");
  const draft = listing(supplier.id, "Thread", "draft");
  sql(
    `update public.listings set model = 'ZX_9"(a),b' where id = '${machine.id}'`,
  );
  await admin.signIn(page.context());
  const main = page.getByRole("main");
  const link = (name: string) => main.getByRole("link", { name });

  // By supplier name, then narrowed by status.
  await page.goto("/admin/listings");
  await main.getByRole("searchbox").fill(supplier.name);
  await main.getByRole("button", { name: "Filter" }).click();
  await expect(link(machine.title)).toBeVisible();
  await expect(link(draft.title)).toBeVisible();
  await main.getByLabel("Status").selectOption("draft");
  await main.getByRole("button", { name: "Filter" }).click();
  await expect(link(machine.title)).toHaveCount(0);
  await expect(link(draft.title)).toBeVisible();
  await link("Clear").click();
  await expect(main.getByRole("searchbox")).toHaveValue("");

  // Quotes, brackets and wildcards are part of the text.
  await page.goto(`/admin/listings?q=${encodeURIComponent('zx_9"(a),b')}`);
  await expect(link(machine.title)).toBeVisible();
  for (const path of ["listings", "suppliers", "rfqs", "audit", "accounts"]) {
    await page.goto(
      `/admin/${path}?q=${encodeURIComponent('%_*\\"),(')}&status=x&category=x&supplier=x&kind=x&from=x`,
    );
    await expect(main.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(main.getByText(/match/)).toBeVisible();
  }

  await page.goto(`/admin/suppliers/${supplier.id}`);
  await expect(link(machine.title)).toBeVisible();
  await expect(main.getByText("Listings (2)")).toBeVisible();
  await link("Add listing").click();
  await expect(main.getByLabel("Supplier that owns this listing")).toHaveValue(
    supplier.id,
  );

  await page.goto(`/admin/accounts?q=${encodeURIComponent(owner.email)}`);
  await expect(main.getByRole("row")).toHaveCount(2);
  await expect(link(supplier.name)).toBeVisible();

  await page.goto("/admin/audit?kind=organization");
  await expect(link(supplier.name).first()).toBeVisible();
});

test("the menu works on a phone, and the accounts page is for admins only", async ({
  page,
  browser,
}) => {
  const [admin, buyer] = await Promise.all([
    person("phone", { admin: "with code" }),
    person("nosy", { name: "Nia Nosy" }),
  ]);
  await page.setViewportSize({ width: 375, height: 800 });
  await admin.signIn(page.context());
  await page.goto("/admin");
  await page.getByRole("button", { name: "Menu" }).click();
  await page
    .getByRole("dialog", { name: "Admin menu" })
    .getByRole("link", { name: "Accounts" })
    .click();
  await page.waitForURL("**/admin/accounts");
  await expect(page.getByRole("dialog")).toHaveCount(0);

  const other = await (await browser.newContext()).newPage();
  await buyer.signIn(other.context());
  await other.goto("/admin/accounts");
  await other.waitForURL("**/account");
  const search = await buyer.api.rpc("admin_find_people", {});
  expect(search.error?.message).toBe("Administrators only");
});
