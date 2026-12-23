import { expect, test } from "@playwright/test";
import { company, listing, person, sql } from "./support/local";

// The site ignores automatic browsers, so these tests name an ordinary one.
const agent =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";

test("a visit is counted without personal data, and only an admin sees it", async ({
  page,
  browser,
}) => {
  const [admin, buyer] = await Promise.all([
    person("analyst", { admin: "with code" }),
    person("curious", { name: "Cleo Curious" }),
  ]);
  const supplier = company("Counted", []);
  const machine = listing(supplier.id, "Counted");
  const own = await browser.newContext({ userAgent: agent });
  const visitor = await own.newPage();
  const counted = () =>
    sql(
      `select string_agg(name, ',' order by id) from private.analytics_events
        where session_id in (select session_id from private.analytics_events where listing_id = '${machine.id}')`,
    );
  await visitor.goto(`/machines?q=${encodeURIComponent(machine.title)}`);
  await expect.poll(counted).toContain("listing_shown");
  await visitor.getByRole("link", { name: machine.title }).first().click();
  await visitor.waitForURL(`**/machines/${machine.slug}`);
  await expect.poll(counted).toContain("listing_view");
  expect((counted().match(/search/g) ?? []).length).toBe(1);
  expect(await own.cookies()).toEqual([]);

  // Neither a robot nor someone who asks not to be tracked is counted.
  const before = counted();
  await page.goto(`/machines/${machine.slug}`);
  const quiet = await browser.newContext({ userAgent: agent });
  await quiet.addInitScript(() =>
    Object.defineProperty(navigator, "globalPrivacyControl", { value: true }),
  );
  const silent = await quiet.newPage();
  await silent.goto(`/machines/${machine.slug}`);
  await silent.waitForLoadState("networkidle");
  expect(counted()).toBe(before);
  const other = await page.request.post("/api/visit", {
    headers: { "user-agent": agent, "sec-fetch-site": "cross-site" },
    data: {},
  });
  expect(other.status()).toBe(403);

  await admin.signIn(page.context());
  await page.goto("/admin/analytics?days=7");
  const main = page.getByRole("main");
  await expect(
    main.getByRole("heading", { name: "Visits per day" }),
  ).toBeVisible();
  await expect(
    main.getByText(machine.title.toLowerCase(), { exact: true }),
  ).toBeVisible();
  await page.goto("/admin/analytics?from=2030-01-01&to=2020-01-01");
  await expect(main.getByRole("alert")).toContainText("last 30 days");

  const refused = await buyer.api.rpc("admin_analytics", {
    from_day: "2026-01-01",
    to_day: "2026-01-02",
  });
  expect(refused.error?.message).toBe("Administrators only");
});
