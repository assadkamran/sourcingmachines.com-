import { expect, test } from "@playwright/test";
import {
  allMailTo,
  company,
  deliverMail,
  linkIn,
  listing,
  mailTo,
  PASSWORD,
  person,
  replay,
  sql,
  testEmail,
} from "./support/local";

test("a visitor signs up from a listing and comes back to send the request", async ({
  page,
  browser,
}) => {
  const seller = await person("seller", { name: "Mei Seller", country: "CN" });
  const supplier = company("Supplier", [seller]);
  const machine = listing(supplier.id, "Mill");
  const form = `/machines/${machine.slug}/request-quote`;
  const email = testEmail("newbuyer");

  await page.goto(`/machines/${machine.slug}`);
  await page.getByRole("link", { name: "Request a quote" }).first().click();
  await page.getByRole("link", { name: "Create an account" }).click();
  await expect(page.getByLabel("Buy machinery")).toBeChecked();
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("Check your email")).toBeVisible();

  // The link is opened on another device, which knows nothing about the first one.
  const phone = await (await browser.newContext()).newPage();
  await phone.goto(linkIn(await mailTo(email, /Confirm/)));
  await phone.getByRole("button", { name: "Confirm" }).click();
  await phone.waitForURL(`**${form}`);

  await phone.getByLabel("Your name").fill("Berta Buyer");
  await phone.getByLabel("Country").selectOption("DE");
  await phone.getByRole("button", { name: "Save profile" }).click();
  await phone.getByLabel("Quantity").fill("3");
  await phone.getByLabel("When do you need it?").fill("By June");
  await phone.getByLabel("Message to the supplier").fill("Three mills, please");
  await phone.getByRole("button", { name: "Send request" }).click();
  await expect(phone.getByText("Request sent to")).toBeVisible();
  expect(
    sql(
      `select quantity || organization_id::text from public.rfqs where listing_id = '${machine.id}'`,
    ),
  ).toBe(`3${supplier.id}`);
});

test("sign-in and password reset return to the wanted page, and only on this site", async ({
  page,
}) => {
  const buyer = await person("returning", { name: "Rita Return" });
  const machine = listing(company("Supplier", []).id, "Lathe");
  const form = `/machines/${machine.slug}/request-quote`;
  const signIn = async () => {
    await page.getByLabel("Email").fill(buyer.email);
    await page.getByLabel("Password").fill(PASSWORD);
    await page
      .getByRole("main")
      .getByRole("button", { name: "Sign in" })
      .click();
  };

  await page.goto(form);
  await page.getByRole("main").getByRole("link", { name: "Sign in" }).click();
  await signIn();
  await page.waitForURL(`**${form}`);

  for (const bad of [
    "https://evil.example/",
    "//evil.example",
    "/\\evil.example",
    "/machines/x/../../auth/sign-in",
  ]) {
    await page.context().clearCookies();
    await page.goto(`/auth/sign-in?next=${encodeURIComponent(bad)}`);
    await signIn();
    await page.waitForURL("**/buyer/dashboard");
  }

  await page.context().clearCookies();
  await page.goto(`/auth/sign-in?next=${form}`);
  await page.getByRole("link", { name: "Forgotten your password?" }).click();
  await page.waitForURL("**/auth/forgot-password?**");
  // The sign-in page stays in the document, hidden.
  await page.getByLabel("Email").filter({ visible: true }).fill(buyer.email);
  await page.getByRole("button", { name: "Send link" }).click();
  await expect(page.getByText("is on its way")).toBeVisible();
  await page.goto(linkIn(await mailTo(buyer.email, /new password/)));
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("link", { name: "Continue where you left off" }).click();
  await page.waitForURL(`**${form}`);
});

test("a supplier's quote reaches the buyer, on the site and by email, without exposing the buyer's address", async ({
  page,
  browser,
}) => {
  const [buyer, seller, outsider] = await Promise.all([
    person("buyer", { name: "Bao Buyer" }),
    person("quoter", { name: "Mei Seller", country: "CN" }),
    person("outsider", { name: "Otto Other" }),
  ]);
  const supplier = company("Supplier", [seller]);
  company("Other", [outsider]);
  const machine = listing(supplier.id, "Press");
  const sent = await buyer.api.from("rfqs").insert({
    listing_id: machine.id,
    quantity: 2,
    destination_country: "DE",
    target_timeline: "Q3",
    message: "Two presses",
  } as never);
  expect(sent.error).toBeNull();
  const id = sql(
    `select id from public.rfqs where listing_id = '${machine.id}'`,
  );

  await seller.signIn(page.context());
  await page.goto("/supplier/dashboard");
  await page.getByRole("link", { name: machine.title }).click();
  await expect(page.getByText("Bao Buyer, Germany")).toBeVisible();
  const quote = page.locator("form", { has: page.getByLabel("Currency") });
  await quote.getByLabel("Total price for 2 units").fill("45000.50");
  await quote.getByLabel("Currency").selectOption("EUR");
  await quote.getByLabel("Valid until").fill("2099-01-31");
  await quote.getByLabel("Lead time").fill("6 weeks");
  await quote.getByLabel("Notes").fill("Packing included");
  const request = page.waitForRequest((r) => r.method() === "POST");
  await quote.getByRole("button", { name: "Send quote" }).click();
  await expect(page.getByText("Quote sent.")).toBeVisible();

  // What the supplier's browser receives, in every form.
  for (const path of [
    "/supplier/dashboard",
    "/supplier/rfqs",
    `/supplier/rfqs/${id}`,
  ]) {
    const html = await (await page.request.get(path)).text();
    expect(html).toContain(machine.title);
    expect(html).not.toContain(buyer.email);
  }
  const everything = await Promise.all([
    seller.api.from("profiles").select("*"),
    seller.api.from("rfqs").select("*"),
    seller.api.from("rfq_messages").select("*"),
    seller.api.rpc("rfq_parties", { rfq_ids: [id] }),
    seller.api.rpc("company_people", { organization_id: supplier.id }),
    seller.api.rpc("rfq_status_history", { rfq_id: id }),
  ]);
  expect(JSON.stringify(everything.map(({ data }) => data))).not.toContain(
    buyer.email,
  );
  const emails = await seller.api.rpc("admin_user_emails", {
    user_ids: [buyer.id],
  });
  expect(emails.error?.code).toBe("42501");

  // The same request from somebody else changes nothing.
  const other = await (await browser.newContext()).newPage();
  await outsider.signIn(other.context());
  await replay(other, await request);
  expect(
    sql(`select count(*) from public.rfq_messages where rfq_id = '${id}'`),
  ).toBe("1");
  for (const side of ["buyer", "supplier"]) {
    await other.goto(`/${side}/rfqs/${id}`);
    await expect(other.getByText("We can't find that page")).toBeVisible();
  }

  deliverMail();
  const mail = await mailTo(buyer.email, /sent you a quote/);
  expect(mail.subject).toContain(supplier.name);
  expect(mail.text).toContain(`/buyer/rfqs/${id}`);
  expect(mail.text).not.toMatch(/45,?000|Packing/);
  // Nobody else is told, and the supplier's inbox never names the buyer's address.
  expect(
    (await allMailTo(outsider.email)).some((m) => /quote/.test(m.subject)),
  ).toBe(false);
  expect(JSON.stringify(await allMailTo(seller.email))).not.toContain(
    buyer.email,
  );

  const own = await (await browser.newContext()).newPage();
  await buyer.signIn(own.context());
  await own.goto(/http:\/\/localhost:3400(\S+)/.exec(mail.text)![1]);
  await expect(own.getByText("EUR 45,000.50")).toBeVisible();
  await own.getByLabel("Your message").fill("Is training included?");
  await own.getByRole("button", { name: "Send message" }).click();
  await expect(own.getByText("Message sent.")).toBeVisible();
  own.on("dialog", (dialog) => dialog.accept());
  await own.getByRole("button", { name: "Close request" }).click();
  await expect(own.getByText("This request is closed")).toBeVisible();
  await expect(own.getByLabel("Your message")).toHaveCount(0);
});

test("a person in a supplier company cannot ask that company for a quote", async ({
  page,
}) => {
  const both = await person("both", { name: "Dual Person" });
  const own = listing(company("Own", [both]).id, "Own machine");
  const other = listing(company("Another", []).id, "Other machine");
  await both.signIn(page.context());

  await page.goto(`/machines/${own.slug}/request-quote`);
  await expect(
    page.getByText("This is your own company's listing"),
  ).toBeVisible();
  await expect(page.getByLabel("Quantity")).toHaveCount(0);
  const direct = await both.api.from("rfqs").insert({
    listing_id: own.id,
    quantity: 1,
    destination_country: "DE",
    target_timeline: "x",
    message: "x",
  } as never);
  expect(direct.error?.message).toBe(
    "You cannot request a quote from your own company",
  );

  // Another supplier is fine. The same form request, aimed at their own listing, is not.
  await page.goto(`/machines/${other.slug}/request-quote`);
  await page.getByLabel("When do you need it?").fill("Q3");
  await page.getByLabel("Message to the supplier").fill("Hello");
  const request = page.waitForRequest((r) => r.method() === "POST");
  await page.getByRole("button", { name: "Send request" }).click();
  await expect(page.getByText("Request sent to")).toBeVisible();
  const answer = await replay(page, await request, (body) =>
    body.replaceAll(other.id, own.id),
  );
  expect(answer).toContain("own company");
  expect(
    sql(`select count(*) from public.rfqs where listing_id = '${own.id}'`),
  ).toBe("0");
  expect(
    sql(`select count(*) from public.rfqs where listing_id = '${other.id}'`),
  ).toBe("1");
});

test("name and country are required by the database, not only by the page", async () => {
  const nameless = await person("nameless");
  const machine = listing(company("Supplier", []).id, "Saw");
  const ask = () =>
    nameless.api.from("rfqs").insert({
      listing_id: machine.id,
      quantity: 1,
      destination_country: "DE",
      target_timeline: "x",
      message: "x",
    } as never);
  expect((await ask()).error?.message).toBe(
    "Add your name and country to your profile first",
  );
  await nameless.api
    .from("profiles")
    .update({ full_name: "Nora", country_code: "NO" })
    .eq("id", nameless.id);
  expect((await ask()).error).toBeNull();
  const cleared = await nameless.api
    .from("profiles")
    .update({ full_name: null })
    .eq("id", nameless.id);
  expect(cleared.error?.code).toBe("23514");
});
