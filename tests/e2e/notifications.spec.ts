import { expect, test } from "@playwright/test";
import { company, listing, person, sql } from "./support/local";

test("a follower and a supplier are told what happened, and reading clears it", async ({
  page,
  browser,
}) => {
  const [seller, fan, admin] = await Promise.all([
    person("notifyseller", { name: "Nora Seller", country: "CN" }),
    person("notifyfan", { name: "Finn Fan" }),
    person("notifyadmin", { admin: "with code" }),
  ]);
  const supplier = company("Notifier", [seller]);
  const machine = listing(supplier.id, "Announced", "submitted");
  // The test helper sets a date on every listing. A first review has none.
  sql(
    `update public.listings set published_at = null where id = '${machine.id}'`,
  );
  await fan.api
    .from("supplier_follows")
    .insert({ organization_id: supplier.id });
  const desk = await (await browser.newContext()).newPage();
  const shop = await (await browser.newContext()).newPage();
  await Promise.all([
    fan.signIn(page.context()),
    seller.signIn(shop.context()),
    admin.signIn(desk.context()),
  ]);
  const badge = (of: typeof page) =>
    of
      .getByRole("navigation", { name: "Your account" })
      .getByRole("link", { name: /^Notifications/ });

  await page.goto("/account/notifications");
  await expect(page.getByText("No notifications yet")).toBeVisible();
  await expect(badge(page)).toHaveText("Notifications");

  await desk.goto(`/admin/listings/${machine.id}`);
  await desk.getByLabel("Action").selectOption("publish");
  await desk.getByRole("textbox", { name: "Reason" }).fill("Looks good");
  await desk.getByRole("button", { name: "Change status" }).click();
  await expect(desk.getByText("Reason: Looks good")).toBeVisible();

  // The follower: from the list to the product.
  await page.reload();
  await expect(badge(page)).toHaveText("Notifications1 unread");
  await expect(
    page.getByText(`${supplier.name} published a new product`),
  ).toBeVisible();
  await page.getByRole("link", { name: machine.title }).click();
  await page.waitForURL(`**/machines/${machine.slug}`);
  await page.goto("/account/notifications");
  await expect(page.getByText("published a new product")).toBeVisible();
  await expect(page.getByText("New", { exact: true })).toHaveCount(0);
  await expect(badge(page)).toHaveText("Notifications");

  // The supplier: the decision without its reason, then a request.
  await shop.goto("/account/notifications");
  await expect(
    shop.getByText("Your listing was approved and is public"),
  ).toBeVisible();
  await expect(shop.getByText("Looks good")).toHaveCount(0);
  const sent = await fan.api.from("rfqs").insert({
    listing_id: machine.id,
    quantity: 1,
    destination_country: "DE",
    target_timeline: "Q1",
    message: "A secret message",
  } as never);
  expect(sent.error).toBeNull();
  await shop.reload();
  await expect(badge(shop)).toHaveText("Notifications2 unread");
  await expect(shop.getByText("A secret message")).toHaveCount(0);
  await expect(shop.getByText("Finn Fan")).toHaveCount(0);
  const received = shop
    .getByRole("listitem")
    .filter({ hasText: "New quote request" });
  await received.getByRole("link").click();
  await shop.waitForURL(/\/supplier\/rfqs\//);
  // Opening the request reads it. The decision is still new.
  await expect(badge(shop)).toHaveText("Notifications1 unread");
  await shop.getByLabel("Message").first().fill("We can deliver");
  await shop.getByRole("button", { name: "Send message" }).click();
  await expect(shop.getByText("Message sent.")).toBeVisible();
  await badge(shop).click();
  await expect(shop.getByText("New", { exact: true })).toHaveCount(1);
  await shop.getByRole("button", { name: "Mark all as read" }).click();
  await expect(badge(shop)).toHaveText("Notifications");

  await page.reload();
  await page
    .getByRole("listitem")
    .filter({ hasText: `${supplier.name} replied` })
    .getByRole("link")
    .click();
  await page.waitForURL(/\/buyer\/rfqs\//);
  await expect(page.getByText("We can deliver")).toBeVisible();

  // A supplier that is hidden again takes its details with it.
  sql(
    `update public.organizations set status = 'suspended' where id = '${supplier.id}'`,
  );
  await page.goto("/account/notifications");
  await expect(
    page.getByText("The supplier published a new product"),
  ).toBeVisible();
  await expect(
    page.getByText("This is not available to you now."),
  ).toBeVisible();
  expect(
    (await page.request.post("/api/notifications", { data: {} })).status(),
  ).toBe(403);
});
