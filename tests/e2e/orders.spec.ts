import { createHmac, randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { company, listing, order, person, sell, sql } from "./support/local";

const SECRET = process.env.PAYMENTS_PRETEND_SECRET;
test.beforeAll(() => {
  if (!SECRET) throw new Error("First run: pnpm payments:pretend on");
});

test("an administrator sells a product, and a buyer pays for it", async ({
  page,
  browser,
}) => {
  const [admin, buyer, seller] = await Promise.all([
    person("shopkeeper", { admin: "with code" }),
    person("customer", { name: "Cara Customer" }),
    person("maker", { name: "Max Maker" }),
  ]);
  const machine = listing(company("Maker", [seller]).id, "Press");
  await admin.signIn(page.context());
  page.on("dialog", (dialog) => dialog.accept());
  const shop = await (await browser.newContext()).newPage();
  await shop.goto(`/machines/${machine.slug}`);
  await expect(shop.getByRole("link", { name: "Buy now" })).toHaveCount(0);

  await page.goto(`/admin/listings/${machine.id}?tab=selling`);
  await page.getByLabel("Buyers can buy this product").check();
  await page.getByLabel("Price for one").fill("1250.10");
  await page.getByLabel("Shipping for one").fill("0.20");
  await page.getByLabel("Number in stock").fill("2");
  await page.getByLabel("Countries you send it to").fill("de, xx");
  await page.getByLabel("Delivery time").fill("4 weeks");
  await page
    .getByLabel("Taxes and duties")
    .fill("Import duty is not included.");
  await page.getByLabel("Returns", { exact: true }).fill("Within 14 days.");
  const reason = page
    .getByRole("tabpanel", { name: "Selling" })
    .getByLabel("Reason", { exact: true });
  await reason.fill("Agreed with the maker");
  const save = page.getByRole("button", { name: "Save selling details" });
  await save.click();
  await expect(page.getByText("XX is not a two-letter")).toBeVisible();
  await page.getByLabel("Countries you send it to").fill("de, fr");
  await save.click();
  await expect
    .poll(() =>
      sql(
        `select countries::text from public.listing_offers where listing_id = '${machine.id}'`,
      ),
    )
    .toBe("{DE,FR}");

  // A visitor signs in first and comes back to the same product.
  await shop.reload();
  await expect(shop.getByText("USD 1,250.10")).toBeVisible();
  await expect(shop.getByText("In stock")).toBeVisible();
  await shop.getByRole("link", { name: "Buy now" }).click();
  await shop.waitForURL(/\/auth\/sign-in\?next=/);
  await buyer.signIn(shop.context());
  await shop.goto(`/checkout/${machine.slug}`);
  await shop.getByLabel("Quantity").fill("2");
  await expect(shop.getByText("USD 2,500.60")).toBeVisible();
  await shop.getByLabel("Street and number").fill("Example Street 1");
  await shop.getByLabel("City").fill("Berlin");
  await shop.getByLabel("Country").selectOption("DE");
  await shop.getByLabel("Phone number").fill("+49 30 123456");
  await shop.getByRole("button", { name: "Continue to payment" }).click();
  await shop.waitForURL(/\/checkout\/pay\//);
  const id = shop.url().split("/").pop()!;

  // Held for this buyer, so nobody else can buy it.
  const other = await (await browser.newContext()).newPage();
  await other.goto(`/machines/${machine.slug}`);
  await expect(other.getByText("Not available now")).toBeVisible();
  await expect(other.getByRole("link", { name: "Buy now" })).toHaveCount(0);

  await shop.getByRole("button", { name: "Pretend it fails" }).click();
  await expect(shop.getByText("The pretend payment failed")).toBeVisible();
  await shop.getByRole("button", { name: "Pretend to pay" }).click();
  await shop.waitForURL(`**/buyer/orders/${id}`);
  await expect(shop.getByText("Payment received.")).toBeVisible();

  // The company that makes it is not told, and others get nothing.
  await seller.signIn(other.context());
  await other.goto(`/buyer/orders/${id}`);
  await expect(other.getByText("Payment received.")).toHaveCount(0);
  expect((await seller.api.from("orders").select("id")).data).toEqual([]);

  await page.goto("/admin/orders?status=paid");
  await page
    .getByRole("row", { name: new RegExp(machine.title) })
    .getByRole("link")
    .click();
  await page.waitForURL(`**/admin/orders/${id}`);
  await page.getByLabel("New status").selectOption("shipped");
  await page.getByLabel("Carrier and tracking number").fill("Test Freight 42");
  const status = page.locator("section", {
    has: page.getByRole("heading", { name: "Status", exact: true }),
  });
  await status.getByLabel("Reason").fill("Sent by the maker");
  await status.getByRole("button", { name: "Change status" }).click();
  await expect(page.getByText("Status changed: paid to shipped")).toBeVisible();

  await shop.goto("/account/notifications");
  await expect(shop.getByText("Your order was shipped")).toBeVisible();
  await shop
    .getByRole("link", { name: new RegExp(machine.title) })
    .first()
    .click();
  await expect(shop.getByText("Test Freight 42")).toBeVisible();

  const refund = page.locator("section", {
    has: page.getByRole("heading", { name: "Refund", exact: true }),
  });
  await refund.getByLabel("Reason").fill("Damaged on the way");
  await refund.getByRole("button", { name: "Refund order" }).click();
  await expect(
    page.getByText("Status changed: shipped to refunded"),
  ).toBeVisible();
  await shop.reload();
  await expect(shop.getByText("Your payment was returned.")).toBeVisible();
});

test("only a signed message of the payment service makes an order paid", async ({
  request,
}) => {
  const buyer = await person("payer", { name: "Pia Payer" });
  const machine = listing(company("Payments", []).id, "Saw");
  sell(machine.id);
  const id = await order(buyer, machine.id);
  const status = () =>
    sql(`select status from public.orders where id = '${id}'`);
  const send = (values: object, key = SECRET!) => {
    const payload = JSON.stringify({
      id: `test_${randomUUID()}`,
      type: "payment_succeeded",
      order_id: id,
      amount: 1100,
      currency: "EUR",
      created: Math.floor(Date.now() / 1000),
      ...values,
    });
    return request.post("/api/payments/events", {
      headers: {
        "content-type": "application/json",
        "x-payment-signature": createHmac("sha256", key)
          .update(payload)
          .digest("hex"),
      },
      data: Buffer.from(payload),
    });
  };
  expect(
    (await request.post("/api/payments/events", { data: "{}" })).status(),
  ).toBe(400);
  expect((await send({}, "guess")).status()).toBe(403);
  expect((await send({ created: 1 })).status()).toBe(403);
  expect(await (await send({ amount: 1 })).json()).toEqual({
    outcome: "wrong_amount",
  });
  expect(status()).toBe("awaiting_payment");
  const event = { id: `test_${randomUUID()}` };
  expect(await (await send(event)).json()).toEqual({ outcome: "paid" });
  expect(await (await send(event)).json()).toEqual({ outcome: "duplicate" });
  expect(status()).toBe("paid");
  expect(
    sql(
      `select stock from public.listing_offers where listing_id = '${machine.id}'`,
    ),
  ).toBe("2");
});

test("a buyer never pays another price than the one they saw", async ({
  page,
}) => {
  const buyer = await person("careful", { name: "Cas Careful" });
  const machine = listing(company("Prices", []).id, "Drill");
  sell(machine.id);
  await buyer.signIn(page.context());
  await page.goto(`/checkout/${machine.slug}`);
  await page.getByLabel("Street and number").fill("Example Street 1");
  await page.getByLabel("City").fill("Paris");
  await page.getByLabel("Country").selectOption("FR");
  await page.getByLabel("Phone number").fill("+33 1 2345");
  sql(
    `update public.listing_offers set price = 2000 where listing_id = '${machine.id}'`,
  );
  await page.getByRole("button", { name: "Continue to payment" }).click();
  await expect(page.getByText("The price has changed.")).toBeVisible();
  await expect(page.getByLabel("City")).toHaveValue("Paris");
  await page.reload();
  await expect(page.getByText("EUR 2,099.50")).toBeVisible();
});
