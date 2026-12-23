import {
  expect,
  test,
  type APIRequestContext,
  type Page,
} from "@playwright/test";
import { company, listing, NO_DATABASE, sql } from "./support/local";

const SITE = "https://sourcingmachines.com";

async function sitemap(request: APIRequestContext) {
  const response = await request.get("/sitemap.xml");
  expect(response.status()).toBe(200);
  return [...(await response.text()).matchAll(/<loc>([^<]+)/g)].map(
    ([, url]) => url,
  );
}

const canonical = (page: Page) => page.locator('link[rel="canonical"]');
const robots = (page: Page) => page.locator('meta[name="robots"]');

async function structuredData(page: Page) {
  const blocks = await page
    .locator('script[type="application/ld+json"]')
    .allTextContents();
  return blocks.map((block) => JSON.parse(block));
}

test("robots.txt points to the sitemap", async ({ request }) => {
  const text = await (await request.get("/robots.txt")).text();
  expect(text).toContain(`Sitemap: ${SITE}/sitemap.xml`);
  expect(text).not.toMatch(/Disallow: \/\s*$/m);
});

test("the sitemap holds public pages only, and follows status changes", async ({
  request,
}) => {
  const supplier = company("Sitemap", []);
  const hidden = company("Hidden", [], "suspended");
  const shown = listing(supplier.id, "Shown");
  const draft = listing(supplier.id, "Draft", "draft");
  const ofHidden = listing(hidden.id, "Of hidden");
  const supplierSlug = supplier.name.toLowerCase().replace(/ /g, "-");
  const hiddenSlug = hidden.name.toLowerCase().replace(/ /g, "-");

  const urls = await sitemap(request);
  expect(new Set(urls).size).toBe(urls.length);
  for (const path of [
    "/",
    "/machines",
    "/categories/cnc-metalworking",
    "/categories/cnc-metalworking-lathes",
    "/suppliers",
    `/suppliers/${supplierSlug}`,
    `/machines/${shown.slug}`,
  ])
    expect(urls).toContain(SITE + path);
  for (const path of [
    `/machines/${draft.slug}`,
    `/machines/${ofHidden.slug}`,
    `/suppliers/${hiddenSlug}`,
    // Demo records are fictional.
    "/machines/cnc-lathe",
    "/suppliers/greyheron-industrial",
  ])
    expect(urls).not.toContain(SITE + path);
  expect(
    urls.filter((url) =>
      /\/(admin|auth|account|buyer|supplier)(\/|$)|request-quote|\?/.test(url),
    ),
  ).toEqual([]);

  sql(
    `update public.organizations set status = 'suspended' where id = '${supplier.id}'`,
  );
  const later = await sitemap(request);
  expect(later).not.toContain(`${SITE}/machines/${shown.slug}`);
  expect(later).not.toContain(`${SITE}/suppliers/${supplierSlug}`);
});

test("without a database the sitemap fails instead of being empty", async ({
  request,
}) => {
  const response = await request.get(`${NO_DATABASE}/sitemap.xml`);
  expect(response.status()).toBeGreaterThanOrEqual(500);
});

test("public pages have their own title, description, heading and address", async ({
  page,
}) => {
  const supplier = company("Titles", []);
  const machine = listing(supplier.id, "Titled");
  const seen = { titles: new Set(), descriptions: new Set() };
  const paths = [
    "/",
    "/machines",
    "/about",
    "/suppliers",
    "/categories/cnc-metalworking",
    "/categories/cnc-metalworking-lathes",
    "/categories/smt-electronics-assembly-conveyors",
    "/categories/material-handling-logistics-conveyors",
    `/suppliers/${supplier.name.toLowerCase().replace(/ /g, "-")}`,
    `/machines/${machine.slug}`,
  ];
  for (const path of paths) {
    await page.goto(path);
    await expect(canonical(page)).toHaveCount(1);
    await expect(canonical(page)).toHaveAttribute(
      "href",
      path === "/" ? new RegExp(`^${SITE}/?$`) : SITE + path,
    );
    await expect(robots(page)).toHaveCount(0);
    await expect(page.locator("h1:visible")).toHaveCount(1);
    await expect(page.locator('meta[property="og:image"]')).toHaveCount(1);
    seen.titles.add(await page.title());
    seen.descriptions.add(
      await page.locator('meta[name="description"]').getAttribute("content"),
    );
  }
  expect(seen.titles.size).toBe(paths.length);
  expect(seen.descriptions.size).toBe(paths.length);
});

test("searches, filters, later pages and demo records are not indexed", async ({
  page,
}) => {
  for (const path of [
    "/machines?q=lathe",
    "/machines?condition=used&price=indicative",
    "/machines?page=2",
    "/categories/cnc-metalworking?condition=used",
  ]) {
    const response = await page.goto(path);
    expect(response!.headers()["x-robots-tag"], path).toBe("noindex, follow");
    await expect(robots(page)).toHaveAttribute("content", /noindex/);
    await expect(canonical(page)).toHaveCount(0);
  }
  for (const path of [
    "/machines/cnc-lathe",
    "/suppliers/greyheron-industrial",
  ]) {
    await page.goto(path);
    await expect(robots(page)).toHaveAttribute("content", /noindex/);
  }
  // A tracking parameter does not make another page.
  await page.goto("/machines?utm_source=test");
  await expect(canonical(page)).toHaveAttribute("href", `${SITE}/machines`);
});

test("structured data matches the page and cannot be broken out of", async ({
  page,
}) => {
  const machine = listing(company("Data", []).id, "Structured");
  const description = "Good </script><script>window.broken = true</script> one";
  sql(
    `update public.listings set description = '${description}', manufacturer = 'Orsteadt',
     price_visibility = 'indicative', currency = 'USD', indicative_price = 5000 where id = '${machine.id}'`,
  );
  await page.goto(`/machines/${machine.slug}`);
  const data = await structuredData(page);
  const product = data.find((item) => item["@type"] === "Product");
  expect(product).toMatchObject({
    name: machine.title,
    description,
    itemCondition: "https://schema.org/NewCondition",
    brand: { name: "Orsteadt" },
  });
  // An indicative price is not an offer.
  expect(product).not.toHaveProperty("offers");
  expect(await page.evaluate(() => "broken" in window)).toBe(false);

  const trail = data.find((item) => item["@type"] === "BreadcrumbList");
  const names = trail.itemListElement.map(({ name }: { name: string }) => name);
  expect(names).toEqual([
    "Home",
    "Machinery",
    "CNC & metalworking",
    machine.title,
  ]);
  for (const name of names)
    await expect(
      page.getByRole("navigation", { name: "Breadcrumb" }).getByText(name),
    ).toBeVisible();

  await page.goto("/machines/cnc-lathe");
  const demo = await structuredData(page);
  expect(demo.some((item) => item["@type"] === "Product")).toBe(false);
});

test("a category links to its subcategories", async ({ page }) => {
  await page.goto("/categories/cnc-metalworking");
  await page
    .getByRole("list", { name: "Subcategories" })
    .getByRole("link", { name: "Lathes" })
    .click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Lathes" }),
  ).toBeVisible();
  await page
    .getByRole("navigation", { name: "Breadcrumb" })
    .getByRole("link", { name: "CNC & metalworking" })
    .click();
  await page.waitForURL("**/categories/cnc-metalworking");
});
