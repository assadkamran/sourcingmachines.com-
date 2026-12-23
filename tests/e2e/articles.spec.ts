import { expect, test } from "@playwright/test";
import sharp from "sharp";
import {
  article,
  company,
  listing,
  person,
  slugOf,
  sql,
  testTitle,
} from "./support/local";

const pasted = `
<h1 onclick="window.hacked = 1">What to ask</h1>
<p style="color:red">Ask for the <b>voltage</b> and the <a href="/machines">machine list</a>.</p>
<p><a href="javascript:window.hacked=1">Bad link</a> <img src=x onerror="window.hacked = 1"></p>
<script>window.hacked = 1</script>
<ul><li>Weight</li><li>Size &lt; 2 m</li></ul>
<table><tr><th>Part</th><th>Size</th></tr><tr><td>Bed</td><td>2 m</td></tr></table>`;

test("an administrator writes, previews and publishes an article", async ({
  page,
  browser,
}) => {
  const [admin, follower] = await Promise.all([
    person("author", { admin: "with code" }),
    person("reader", { name: "Rae Reader" }),
  ]);
  const supplier = company("Subject", []);
  await follower.api
    .from("supplier_follows")
    .insert({ organization_id: supplier.id } as never);
  await admin.signIn(page.context());
  const title = testTitle("Lathe guide");
  const slug = slugOf(title);
  const tab = (name: string) => page.getByRole("tab", { name });
  const visitor = await (await browser.newContext()).newPage();

  await page.goto("/admin/articles/new");
  await page.getByLabel("Title", { exact: true }).fill(title);
  const editor = page.getByRole("textbox", { name: "Text", exact: true });
  await editor.click();
  await page.keyboard.type("First line");
  await page.getByRole("button", { name: "Heading", exact: true }).click();
  await page.keyboard.press("Enter");
  await page.keyboard.type("Second line");
  await page.getByRole("button", { name: "Edit HTML" }).click();
  await expect(editor).toHaveValue(/<h2>First line<\/h2>/);
  await expect(editor).toHaveValue(/Second line/);
  await editor.fill(pasted);
  await page.getByRole("button", { name: "Back to the editor" }).click();
  await expect(
    editor.getByRole("heading", { name: "What to ask" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Save draft" }).click();
  await page.waitForURL(/\/admin\/articles\/[0-9a-f-]{36}$/);
  const id = page.url().split("/").pop()!;
  await page.reload();

  // Not without a summary, and not public yet.
  page.on("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await expect(page.getByText("Write a summary and the text")).toBeVisible();
  expect((await visitor.goto(`/insights/${slug}`))!.status()).toBe(404);

  await page.getByLabel("Summary").fill("Questions to ask before you buy.");
  await tab("Details").click();
  await page.getByLabel("Written by").fill("Pat Probe");
  await page.getByLabel("About a supplier").selectOption(supplier.id);
  await page.getByLabel("CNC & Metalworking", { exact: false }).first().check();
  await tab("Search engines").click();
  await page.getByLabel("Search title").fill("Buying a lathe in China");
  await page.getByLabel("Search description").fill("Seven questions.");
  await expect(page.getByText("Buying a lathe in China | ")).toBeVisible();
  await page.getByRole("button", { name: "Save article" }).click();
  await expect(page.getByText("Article saved.")).toBeVisible();

  await tab("Cover picture").click();
  await page.getByLabel("Picture", { exact: true }).setInputFiles({
    name: "cover.png",
    mimeType: "image/png",
    buffer: await sharp({
      create: { width: 900, height: 600, channels: 3, background: "#446" },
    })
      .png()
      .toBuffer(),
  });
  await page.getByLabel("Picture description").fill("A blue square");
  await page.getByRole("button", { name: "Save cover" }).click();
  await expect(page.getByText("Cover saved.")).toBeVisible();
  const cover = `/article-images/${sql(`select cover_path from public.articles where id = '${id}'`)}`;
  expect((await visitor.request.get(cover)).status()).toBe(404);

  await page.goto(`/admin/articles/${id}/preview`);
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  await expect(page.getByRole("img", { name: "A blue square" })).toBeVisible();

  await page.goto(`/admin/articles/${id}`);
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await expect(
    page.getByRole("link", { name: "View public page" }),
  ).toBeVisible();

  // What everyone sees.
  expect((await visitor.goto(`/insights/${slug}`))!.status()).toBe(200);
  await expect(visitor).toHaveTitle(
    "Buying a lathe in China | SourcingMachines",
  );
  await expect(visitor.locator('meta[name="description"]')).toHaveAttribute(
    "content",
    "Seven questions.",
  );
  await expect(visitor.locator("h1")).toHaveText(title);
  await expect(visitor.getByText("By Pat Probe")).toBeVisible();
  await expect(
    visitor.getByRole("heading", { name: "What to ask" }),
  ).toBeVisible();
  await expect(
    visitor.getByRole("link", { name: "machine list" }),
  ).toHaveAttribute("href", "/machines");
  await expect(
    visitor.getByRole("columnheader", { name: "Part" }),
  ).toBeVisible();
  await expect(visitor.getByText("Size < 2 m")).toBeVisible();
  await expect(visitor.getByRole("link", { name: "Bad link" })).toHaveCount(0);
  await expect(
    visitor.getByRole("link", { name: supplier.name }),
  ).toBeVisible();
  expect(await visitor.evaluate(() => "hacked" in window)).toBe(false);
  expect(
    await visitor.locator("article [onclick], article [style*=red]").count(),
  ).toBe(0);
  expect((await visitor.request.get(cover)).status()).toBe(200);
  const data = (
    await visitor
      .locator('script[type="application/ld+json"]')
      .allTextContents()
  ).map((text) => JSON.parse(text));
  expect(data.find((item) => item["@type"] === "Article")).toMatchObject({
    headline: title,
    author: { "@type": "Person", name: "Pat Probe" },
  });
  await visitor.goto(`/suppliers/${slugOf(supplier.name)}`);
  await expect(visitor.getByRole("link", { name: title })).toBeVisible();
  await visitor.goto("/insights");
  await expect(visitor.getByRole("link", { name: title })).toBeVisible();
  expect(await (await visitor.request.get("/sitemap.xml")).text()).toContain(
    `/insights/${slug}<`,
  );

  // The follower hears about it.
  const reader = await (await browser.newContext()).newPage();
  await follower.signIn(reader.context());
  await reader.goto("/account/notifications");
  await expect(
    reader.getByText(`New article about ${supplier.name}`),
  ).toBeVisible();
  await reader.getByRole("link", { name: title }).click();
  await reader.waitForURL(`**/insights/${slug}`);

  // Off the site again.
  await page.reload();
  await page.getByRole("button", { name: "Unpublish" }).click();
  await expect(
    page.getByRole("link", { name: "Preview", exact: true }),
  ).toBeVisible();
  expect((await visitor.goto(`/insights/${slug}`))!.status()).toBe(404);
  expect((await visitor.request.get(cover)).status()).toBe(404);
});

test("a changed article address sends visitors on, and search text is optional", async ({
  page,
  request,
}) => {
  const admin = await person("renamer", { admin: "with code" });
  const guide = article("Renamed");
  const machine = listing(company("Search text", []).id, "Press");
  await admin.signIn(page.context());

  await page.goto(`/admin/articles/${guide.id}?tab=details`);
  await page.getByLabel("Web address").fill(`${guide.slug}-new`);
  await page.getByRole("button", { name: "Save article" }).click();
  await expect(page.getByText("Article saved.")).toBeVisible();
  const old = await request.get(`/insights/${guide.slug}`, { maxRedirects: 0 });
  expect(old.status()).toBe(301);
  expect(old.headers().location).toMatch(
    new RegExp(`/insights/${guide.slug}-new$`),
  );

  await page.goto(`/machines/${machine.slug}`);
  await expect(page).toHaveTitle(new RegExp(machine.title));
  await page.goto(`/admin/listings/${machine.id}?tab=links`);
  await page.getByLabel("Search title").fill("Hydraulic press from Qingdao");
  await page.getByRole("button", { name: "Save details" }).click();
  await expect(page.getByText("Listing saved.")).toBeVisible();
  await page.goto(`/machines/${machine.slug}`);
  await expect(page).toHaveTitle(
    "Hydraulic press from Qingdao | SourcingMachines",
  );
  await expect(page.locator("h1:visible")).toHaveText(machine.title);
});

test("only administrators reach the article pages and actions", async ({
  page,
}) => {
  const seller = await person("notadmin", { name: "Nia Notadmin" });
  await seller.signIn(page.context());
  await page.goto("/admin/articles");
  await expect(page.getByRole("link", { name: "Add article" })).toHaveCount(0);
  const { error } = await seller.api.rpc("admin_save_article", {
    article_id: null as unknown as string,
    input: { slug: "e2e-probe-forged", title: "Forged" },
    category_ids: [],
  });
  expect(error?.code).toBe("42501");
});
