import { expect, test, type Page } from "@playwright/test";
import {
  company,
  linkIn,
  listing,
  mailTo,
  PASSWORD,
  person,
  slugOf,
  sql,
  testEmail,
  testTitle,
  unique,
} from "./support/local";

const photo = "public/images/listings/cnc-lathe.webp";
const pdf = {
  name: "paper.pdf",
  mimeType: "application/pdf",
  buffer: Buffer.from("%PDF-1.4\n%%EOF"),
};

const tab = (page: Page, name: string | RegExp) =>
  page.getByRole("tab", { name }).click();
const panel = (page: Page, name: string) =>
  page.locator("section", {
    has: page.getByRole("heading", { name, exact: true }),
  });

async function decide(page: Page, choice: string, reason: string) {
  const status = panel(page, "Status");
  await status.getByLabel("Action").selectOption(choice);
  await status.getByLabel("Reason").fill(reason);
  await status.getByRole("button", { name: "Change status" }).click();
  await expect(page.getByText(`Reason: ${reason}`)).toBeVisible();
}

async function submit(page: Page) {
  page.once("dialog", (dialog) => dialog.accept());
  await page
    .getByRole("button", { name: "Submit for review", exact: true })
    .click();
  await expect(
    page.getByText("An administrator is reviewing this company"),
  ).toBeVisible();
}

test("an application from sign-up to an approved public profile", async ({
  page,
  browser,
  request,
}) => {
  test.setTimeout(120_000);
  const email = testEmail("applicant");
  const name = testTitle("Works");
  const slug = slugOf(name);
  const admin = await person("judge", { admin: "with code" });
  const desk = await (await browser.newContext()).newPage();
  await admin.signIn(desk.context());

  // An unconfirmed email address cannot get in.
  await page.goto("/auth/sign-up?intent=supplier");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("Check your email")).toBeVisible();
  await page.goto("/auth/sign-in?next=/supplier/onboarding");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("main").getByRole("button", { name: "Sign in" }).click();
  await expect(
    page.getByText("Confirm your email address first"),
  ).toBeVisible();

  await page.goto(linkIn(await mailTo(email, /Confirm/)));
  await page.getByRole("button", { name: "Confirm" }).click();
  await page.waitForURL(/\/supplier\/onboarding/, { timeout: 15_000 });

  // An unfinished draft is kept and says what is missing.
  await page.getByLabel("Company name").fill(name);
  await page.getByLabel("Country *").selectOption("DE");
  await page.getByRole("button", { name: "Save draft and continue" }).click();
  await page.waitForURL(/\/supplier\/company\/[0-9a-f-]{36}$/);
  const id = page.url().split("/").pop()!;
  // Next.js keeps the form just left in the page, hidden. A reload drops it.
  await page.reload();
  const status = panel(page, "Status");
  await expect(status.getByText("Contact phone number")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Submit for review", exact: true }),
  ).toHaveCount(0);
  await page.getByLabel("Company registration number").fill(`E2E-${unique()}`);
  await page.getByLabel("Full name").fill("Wei Li");
  await page.getByLabel("Phone number *").fill("+86 755 1234 5678");
  await page.getByLabel("Company description").fill("Makers of test machines.");
  await page.getByRole("button", { name: "Save draft", exact: true }).click();
  await expect(page.getByText("Company saved.")).toBeVisible();

  // Optional files and a link.
  await tab(page, /^Photos/);
  const shown = panel(page, "Photos, certificates and awards");
  const papers = panel(page, "Business license and supporting documents");
  await shown.getByLabel("What is it?").selectOption("photo");
  await shown.getByLabel("Description").fill("Assembly hall");
  await shown
    .getByLabel("File", { exact: true })
    .setInputFiles({ ...pdf, name: "fake.png", mimeType: "image/png" });
  await shown.getByLabel("Show this on our public page").check();
  await shown.getByRole("button", { name: "Upload file" }).click();
  await expect(shown.getByText("A photo must be a JPEG")).toBeVisible();
  await shown.getByLabel("File", { exact: true }).setInputFiles(photo);
  await shown.getByRole("button", { name: "Upload file" }).click();
  await expect(shown.getByText("Waiting for an administrator")).toBeVisible();
  await shown.getByLabel("What is it?").selectOption("certificate");
  await shown.getByLabel("Description").fill("CE certificate");
  await shown.getByLabel("File", { exact: true }).setInputFiles(pdf);
  await shown.getByRole("button", { name: "Upload file" }).click();
  await expect(shown.getByText("Private", { exact: true })).toBeVisible();
  await papers.getByLabel("What is it?").selectOption("license");
  await papers.getByLabel("Description").fill("License scan");
  await papers.getByLabel("File", { exact: true }).setInputFiles(photo);
  await papers.getByRole("button", { name: "Upload file" }).click();
  await expect(papers.getByText("License scan").first()).toBeVisible();
  await tab(page, /^Links/);
  await page.getByLabel("Site").selectOption("linkedin");
  await page.getByLabel("Link", { exact: true }).fill("https://evil.example/");
  await page.getByLabel("Show this on our public page").last().check();
  await page.getByRole("button", { name: "Add link" }).click();
  await expect(page.getByText("does not belong to the site")).toBeVisible();
  await page
    .getByLabel("Link", { exact: true })
    .fill("https://www.linkedin.com/company/test");
  await page.getByRole("button", { name: "Add link" }).click();
  await expect(page.getByText("Link added.")).toBeVisible();

  await page.getByRole("link", { name: "Preview public page" }).click();
  await page.waitForURL("**/preview");
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  await expect(page.getByAltText("Assembly hall")).toBeVisible();
  await expect(page.getByText("License scan")).toHaveCount(0);
  await expect(page.getByText("CE certificate")).toHaveCount(0);
  await page.goto(`/supplier/company/${id}`);
  await submit(page);

  // Pending: private and locked.
  expect((await request.get(`/suppliers/${slug}`)).status()).toBe(404);
  await expect(page.getByRole("button", { name: /^Save/ })).toHaveCount(0);

  // Changes requested, then approved.
  await desk.goto(`/admin/suppliers/${id}?tab=application`);
  await expect(desk.getByText("Wei Li")).toBeVisible();
  await expect(desk.getByText(email).first()).toBeVisible();
  await decide(desk, "request_changes", "Please add the address");
  await page.reload();
  await expect(page.getByText("Please add the address")).toBeVisible();
  await page.getByLabel("Business address").fill("1 Mill Road");
  page.once("dialog", (dialog) => dialog.accept());
  await page
    .getByRole("button", { name: "Save and submit for review" })
    .click();
  await expect(
    page.getByText("An administrator is reviewing this company"),
  ).toBeVisible();
  await desk.reload();
  await expect(desk.getByText("1 Mill Road")).toBeVisible();
  await decide(desk, "approve", "Checked");

  // Public now, but nothing that still waits or is private.
  const visitor = await (await browser.newContext()).newPage();
  await visitor.goto(`/suppliers/${slug}`);
  await expect(visitor.getByRole("heading", { level: 1, name })).toBeVisible();
  await expect(visitor.getByText("Joined SourcingMachines on")).toBeVisible();
  await expect(visitor.getByAltText("Assembly hall")).toHaveCount(0);
  const paths = sql(
    `select kind || '=' || path from public.organization_files where organization_id = '${id}'`,
  ).split("\n");
  const fileAt = (kind: string) =>
    `/supplier-files/${paths.find((line) => line.startsWith(`${kind}=`))!.split("=")[1]}`;
  for (const kind of ["photo", "license", "certificate"])
    expect((await request.get(fileAt(kind))).status(), kind).toBe(404);

  const waiting = desk
    .getByRole("listitem")
    .filter({ hasText: "Assembly hall" });
  await waiting.getByLabel("Decision").selectOption("approve");
  await waiting.getByRole("button", { name: "Save decision" }).click();
  await expect(waiting.getByText("approved", { exact: true })).toBeVisible();
  const link = desk.getByRole("listitem").filter({ hasText: "linkedin.com" });
  await link.getByLabel("Decision").selectOption("refuse");
  await link.getByRole("button", { name: "Save decision" }).click();
  await expect(desk.getByText("Give the supplier a reason")).toBeVisible();
  await link.getByLabel("Reason").fill("Page is empty");
  await link.getByRole("button", { name: "Save decision" }).click();
  await expect(link.getByText("rejected", { exact: true })).toBeVisible();

  await visitor.reload();
  await expect(visitor.getByAltText("Assembly hall")).toBeVisible();
  expect((await request.get(fileAt("photo"))).status()).toBe(200);
  expect((await request.get(fileAt("license"))).status()).toBe(404);
  const html = await (await request.get(`/suppliers/${slug}`)).text();
  for (const secret of [
    email,
    "1234 5678",
    "Wei Li",
    "Mill Road",
    "License scan",
    "CE certificate",
    "linkedin.com/company",
  ])
    expect(html, secret).not.toContain(secret);

  // An approved link and certificate appear. One taken back is gone at once.
  await page.goto(`/supplier/company/${id}?tab=files`);
  await shown
    .getByRole("listitem")
    .filter({ hasText: "CE certificate" })
    .getByRole("button", { name: "Ask to show" })
    .click();
  await expect(shown.getByText("Waiting for an administrator")).toBeVisible();
  await desk.reload();
  await link.getByText("Change the decision").click();
  for (const item of [
    link,
    desk.getByRole("listitem").filter({ hasText: "CE certificate" }),
  ]) {
    await item.getByLabel("Decision").selectOption("approve");
    await item.getByRole("button", { name: "Save decision" }).click();
    await expect(item.getByText("approved", { exact: true })).toBeVisible();
  }
  await visitor.reload();
  await expect(visitor.getByRole("link", { name: "LinkedIn" })).toBeVisible();
  await expect(
    visitor.getByRole("link", { name: "CE certificate (PDF)" }),
  ).toBeVisible();
  const paper = await request.get(fileAt("certificate"));
  expect(paper.headers()["content-disposition"]).toContain("attachment");
  await shown
    .getByRole("listitem")
    .filter({ hasText: "CE certificate" })
    .getByRole("button", { name: "Keep private" })
    .click();
  await expect(shown.getByText("Private", { exact: true })).toBeVisible();
  expect((await request.get(fileAt("certificate"))).status()).toBe(404);

  // The contact setting, and the seller tools.
  await page.goto(`/supplier/company/${id}`);
  await page.getByLabel("Show the company email").check();
  await page.getByRole("button", { name: "Save company" }).click();
  await expect(page.getByText("Company saved.")).toBeVisible();
  await visitor.reload();
  await expect(visitor.getByRole("link", { name: email })).toBeVisible();
  await page.goto("/supplier/listings/new");
  await expect(
    page.getByRole("heading", { name: "Add listing" }),
  ).toBeVisible();
});

test("a buyer saves, follows and asks a supplier for a quote", async ({
  page,
}) => {
  const buyer = await person("fan", { name: "Finn Fan" });
  const supplier = company("Followed", []);
  const machine = listing(supplier.id, "Followed");
  const path = `/suppliers/${slugOf(supplier.name)}`;

  // From the product, signed out, and back again after sign-in.
  await page.goto(`/machines/${machine.slug}`);
  await page.getByRole("tab", { name: "Supplier information" }).click();
  await page.getByRole("link", { name: "View supplier profile" }).click();
  await page.waitForURL(`**${path}`);
  await page.getByRole("link", { name: "Favorite supplier" }).click();
  await page.getByLabel("Email").fill(buyer.email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("main").getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(`**${path}`);
  expect(
    (await page.request.get(path)).headers()["x-robots-tag"],
  ).toBeUndefined();

  await page.getByRole("button", { name: "Favorite supplier" }).click();
  await expect(
    page.getByRole("button", { name: "Remove from favorites" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Follow supplier" }).click();
  await expect(
    page.getByRole("button", { name: "Unfollow supplier" }),
  ).toBeVisible();
  await page.goto("/buyer/suppliers");
  await expect(page.getByRole("link", { name: supplier.name })).toHaveCount(2);
  await expect(page.getByRole("link", { name: machine.title })).toBeVisible();
  await page.getByRole("button", { name: "Unfollow" }).click();
  await expect(page.getByRole("link", { name: supplier.name })).toHaveCount(1);

  await page.goto(path);
  await page.getByRole("link", { name: "Request a quote" }).first().click();
  await page.waitForURL(`**/machines/${machine.slug}/request-quote`);
});

test("an admin sets the license rule, and an owner keeps other people out", async ({
  page,
  browser,
}) => {
  const [admin, owner, other] = await Promise.all([
    person("ruler", { admin: "with code" }),
    person("holder", { name: "Hana Holder", country: "CN" }),
    person("stranger", { name: "Sam Stranger" }),
  ]);
  const supplier = company("Private", [owner], "draft");
  const before = sql("select license_required from public.supplier_settings");
  try {
    await admin.signIn(page.context());
    await page.goto("/admin/suppliers/settings");
    const target = before === "t" ? "optional" : "required";
    await page.getByLabel("Change to").selectOption(target);
    await page.getByLabel("Reason").fill("Test of the rule");
    await page.getByRole("button", { name: "Save setting" }).click();
    await expect(
      page.getByText(`a business license is ${target}`),
    ).toBeVisible();
  } finally {
    sql(
      `update public.supplier_settings set license_required = '${before}'; alter table public.admin_audit_events disable trigger append_only; delete from public.admin_audit_events where actor_id = '${admin.id}'; alter table public.admin_audit_events enable trigger append_only;`,
    );
  }

  const visitor = await (await browser.newContext()).newPage();
  await other.signIn(visitor.context());
  await visitor.goto(`/supplier/company/${supplier.id}`);
  await expect(
    visitor.getByRole("heading", { name: "We can't find that page" }),
  ).toBeVisible();
  await expect(visitor.getByRole("banner")).toHaveCount(1);
  await visitor.goto(`/supplier/company/${supplier.id}/preview`);
  await expect(
    visitor.getByRole("heading", { name: "We can't find that page" }),
  ).toBeVisible();
});
