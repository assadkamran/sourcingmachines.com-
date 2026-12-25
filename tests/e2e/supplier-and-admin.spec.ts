import { expect, test, type Page } from "@playwright/test";
import {
  API,
  company,
  deliverMail,
  listing,
  mailTo,
  PASSWORD,
  person,
  replay,
  slugOf,
  sql,
  testTitle,
  totp,
  unique,
} from "./support/local";

const decide = async (page: Page, choice: string, reason: string) => {
  const panel = page.locator("section", {
    has: page.getByRole("heading", { name: "Status", exact: true }),
  });
  await panel
    .getByLabel("New status")
    .or(panel.getByLabel("Action"))
    .selectOption(choice);
  await panel.getByLabel("Reason").fill(reason);
  await panel.getByRole("button", { name: "Change status" }).click();
  await expect(page.getByText(`Reason: ${reason}`)).toBeVisible();
};

test("a supplier registers, gets approved and publishes a listing", async ({
  page,
  browser,
}) => {
  const [owner, admin] = await Promise.all([
    person("owner", { name: "Olga Owner", country: "CN" }),
    person("reviewer", { admin: "with code" }),
  ]);
  const desk = await (await browser.newContext()).newPage();
  await Promise.all([
    owner.signIn(page.context()),
    admin.signIn(desk.context()),
  ]);
  const companyName = testTitle("Company");
  const title = testTitle("Drill");

  await page.goto("/supplier/onboarding");
  await page.getByLabel("Company name").fill(companyName);
  await page.getByLabel("Country *").selectOption("CN");
  await page.getByLabel("City").fill("Wuxi");
  await page.getByLabel("Company registration number").fill(`E2E ${unique()}`);
  await page.getByLabel("Full name").fill("Olga Owner");
  await page.getByLabel("Phone number").first().fill("+86 510 1234 5678");
  await page.getByRole("button", { name: "Save draft and continue" }).click();
  await page.waitForURL(/\/supplier\/company\/[0-9a-f-]{36}$/);
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Submit for review" }).first().click();
  await expect(
    page.getByText("An administrator is reviewing this company"),
  ).toBeVisible();
  const organization = sql(
    `select id from public.organizations where name = '${companyName}'`,
  );
  expect(
    (await page.request.get(`/suppliers/${slugOf(companyName)}`)).status(),
  ).toBe(404);

  await desk.goto(`/admin/suppliers/${organization}`);
  await decide(desk, "approve", "Documents checked");

  await page.goto("/supplier/listings/new");
  await page.getByLabel("Title").fill(title);
  await page.locator("[name=category_id]:visible").selectOption({ index: 1 });
  await page.locator("[name=condition]:visible").selectOption("new");
  await page.locator("[name=description]:visible").fill("A drill for tests.");
  await page.getByRole("button", { name: "Save draft" }).click();
  await page.waitForURL(/\/supplier\/listings\/[0-9a-f-]{36}$/);
  const id = page.url().split("/").pop()!;
  await page.getByRole("tab", { name: "Photos" }).click();
  await page.locator("[name=file]:visible").setInputFiles({
    name: "fake.png",
    mimeType: "image/png",
    buffer: Buffer.from("<script>alert(1)</script>"),
  });
  const photo = page.locator("form", { has: page.locator("[name=file]") });
  await photo.locator("[name=alt_text]").fill("Test photo");
  await photo.getByRole("button", { name: "Upload photo" }).click();
  await expect(page.getByText("not a JPEG, PNG or WebP")).toBeVisible();
  await page
    .locator("[name=file]:visible")
    .setInputFiles("public/images/listings/cnc-lathe.webp");
  await photo.getByRole("button", { name: "Upload photo" }).click();
  await expect(page.getByAltText("Test photo")).toBeVisible();
  await page.getByRole("tab", { name: "General" }).click();
  await page.getByRole("button", { name: "Save and send for review" }).click();
  await expect(
    page.getByText("An administrator will review this listing"),
  ).toBeVisible();
  expect((await page.request.get(`/machines/${slugOf(title)}`)).status()).toBe(
    404,
  );

  await desk.goto(`/admin/listings/${id}`);
  await decide(desk, "reject", "Please add the model");
  deliverMail();
  const refusal = await mailTo(owner.email, /was not approved/);
  expect(refusal.text).toContain(`/supplier/listings/${id}`);
  expect(refusal.text).not.toContain("Please add the model");
  expect(refusal.text).not.toContain(admin.email);

  await page.reload();
  await expect(page.getByText("Please add the model")).toBeVisible();
  await page.getByRole("tab", { name: "General" }).click();
  await page.locator("[name=model]:visible").fill("D-1");
  await page.getByRole("button", { name: "Save and send for review" }).click();
  await expect(
    page.getByText("An administrator will review this listing"),
  ).toBeVisible();
  await desk.reload();
  await decide(desk, "publish", "Complete now");
  expect((await page.request.get(`/machines/${slugOf(title)}`)).status()).toBe(
    200,
  );
  deliverMail();
  await mailTo(owner.email, /was approved/);
  // Delivered once, not again on the next round.
  expect(
    sql(
      `select count(*) from private.email_outbox where recipient_id = '${owner.id}' and sent_at is null`,
    ),
  ).toBe("0");

  await decide(desk, "suspend", "Complaint");
  expect((await page.request.get(`/machines/${slugOf(title)}`)).status()).toBe(
    404,
  );
  expect(
    sql(
      `select string_agg(action || ':' || reason, '|' order by id) from public.admin_audit_events where entity_id = '${id}' and actor_id = '${admin.id}'`,
    ),
  ).toBe("reject:Please add the model|publish:Complete now|suspend:Complaint");
});

test("an administrator needs the authenticator code, on the pages and in the API", async ({
  page,
}) => {
  const admin = await person("newadmin", { admin: "password only" });
  const submitted = listing(company("Supplier", []).id, "Waiting", "submitted");
  const signIn = async () => {
    await page.goto("/auth/sign-in");
    await page.getByLabel("Email").fill(admin.email);
    await page.getByLabel("Password").fill(PASSWORD);
    await page
      .getByRole("main")
      .getByRole("button", { name: "Sign in" })
      .click();
    await page.waitForURL("**/admin/verify");
  };

  await signIn();
  await page.goto("/admin/listings");
  await page.waitForURL("**/admin/verify");
  const review = await admin.api.rpc("admin_set_listing_status", {
    listing_id: submitted.id,
    action: "publish",
    reason: "x",
  });
  expect(review.error?.message).toBe("Administrators only");
  expect(
    (await admin.api.from("admin_audit_events").select("id")).data,
  ).toEqual([]);

  await page.getByRole("button", { name: "Set up the app" }).click();
  const secret = (await page.locator("code").innerText()).trim();
  await expect(page.getByRole("img", { name: /QR code/ })).toBeVisible();
  await page
    .getByLabel("6-digit code")
    .fill(totp(secret) === "000000" ? "111111" : "000000");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("This code did not work")).toBeVisible();
  await page.getByLabel("6-digit code").fill(totp(secret));
  await page.getByRole("button", { name: "Continue" }).click();
  await page.waitForURL(/\/admin$/);
  await expect(page.getByText("Listings to review")).toBeVisible();

  // A second sign-in with the password alone cannot replace the app.
  const thief = await admin.api.auth.signInWithPassword({
    email: admin.email,
    password: PASSWORD,
  });
  expect(thief.error).toBeNull();
  const factors = await admin.api.auth.mfa.listFactors();
  expect(
    (
      await admin.api.auth.mfa.enroll({
        factorType: "totp",
        friendlyName: "thief",
      })
    ).error,
  ).not.toBeNull();
  expect(
    (await admin.api.auth.mfa.unenroll({ factorId: factors.data!.totp[0].id }))
      .error,
  ).not.toBeNull();
  await page.context().clearCookies();
  await signIn();
  await expect(
    page.getByRole("button", { name: "Set up the app" }),
  ).toHaveCount(0);
  await page.getByLabel("6-digit code").fill(totp(secret));
  await page.getByRole("button", { name: "Continue" }).click();
  await page.waitForURL(/\/admin$/);
});

test("an administrator moderates a quote request, and nobody else can", async ({
  page,
  browser,
}) => {
  const [admin, buyer] = await Promise.all([
    person("moderator", { admin: "with code" }),
    person("asker", { name: "Asa Asker" }),
  ]);
  const machine = listing(company("Supplier", []).id, "Shear");
  await buyer.api.from("rfqs").insert({
    listing_id: machine.id,
    quantity: 1,
    destination_country: "SE",
    target_timeline: "Q1",
    message: "Hello",
  } as never);
  const id = sql(
    `select id from public.rfqs where listing_id = '${machine.id}'`,
  );
  await admin.signIn(page.context());
  await page.goto(`/admin/rfqs/${id}`);
  await expect(page.getByLabel("Your message")).toHaveCount(0);
  const request = page.waitForRequest((r) => r.method() === "POST");
  await decide(page, "closed", "Asked by phone");
  sql(`update public.rfqs set status = 'open' where id = '${id}'`);

  const own = await (await browser.newContext()).newPage();
  for (const who of ["visitor", "buyer"]) {
    if (who === "buyer") await buyer.signIn(own.context());
    await replay(own, await request);
    expect(sql(`select status from public.rfqs where id = '${id}'`)).toBe(
      "open",
    );
  }
  await own.goto("/admin");
  await own.waitForURL("**/account");
  await own.goto(`/buyer/rfqs/${id}`);
  await expect(
    own.getByText("Status changed to closed by the administrator"),
  ).toBeVisible();
  expect(await own.content()).not.toContain("Asked by phone");
  // The API lists no audit entries for a buyer either.
  expect(API).toMatch(/127\.0\.0\.1|localhost/);
  expect(
    (await buyer.api.from("admin_audit_events").select("id")).data,
  ).toEqual([]);
});
