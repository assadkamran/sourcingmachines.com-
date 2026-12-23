import { execFileSync } from "node:child_process";
import { API, sql } from "./local";

// Removes only what the tests made: accounts at probe.test and records whose address
// starts with e2e-probe. Runs before (after an interrupted run) and after the tests.
export default async function cleanUp() {
  const files = sql(`
    select o.bucket_id || '|' || o.name from storage.objects o
    join public.organizations c on c.id::text = split_part(o.name, '/', 1)
    where o.bucket_id in ('listing-images', 'supplier-files') and c.slug like 'e2e-probe-%'
    union all select o.bucket_id || '|' || o.name from storage.objects o
    join public.articles a on a.id::text = split_part(o.name, '/', 1)
    where o.bucket_id = 'article-images' and a.slug like 'e2e-probe-%'`);
  if (files) {
    const status = execFileSync(
      "pnpm",
      ["-s", "supabase", "status", "-o", "env"],
      {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
      },
    );
    const key = /^(?:SECRET_KEY|SERVICE_ROLE_KEY)="([^"]+)/m.exec(status)![1];
    for (const bucket of [
      "listing-images",
      "supplier-files",
      "article-images",
    ]) {
      const prefixes = files
        .split("\n")
        .filter((line) => line.startsWith(`${bucket}|`))
        .map((line) => line.slice(bucket.length + 1));
      if (prefixes.length)
        await fetch(`${API}/storage/v1/object/${bucket}`, {
          method: "DELETE",
          headers: {
            apikey: key,
            authorization: `Bearer ${key}`,
            "content-type": "application/json",
          },
          body: JSON.stringify({ prefixes }),
        });
    }
  }
  sql(`
    begin;
    create temp table people on commit drop as
      select id from auth.users where email like 'e2e-%@probe.test';
    create temp table things on commit drop as
      select id from public.listings where slug like 'e2e-probe-%'
      union all select id from public.organizations where slug like 'e2e-probe-%'
      union all select id from public.orders where buyer_id in (select id from people)
      union all select id from public.rfqs where buyer_id in (select id from people)
      union all select id from public.articles where slug like 'e2e-probe-%'
      union all select id from people;
    -- Whole visits that touched a test record.
    delete from private.analytics_events where session_id in (
      select session_id from private.analytics_events
      where listing_id in (select id from things) or organization_id in (select id from things)
        or article_id in (select id from things));
    delete from private.payment_events where order_id in (select id from things);
    delete from public.orders where buyer_id in (select id from people);
    delete from public.rfqs where buyer_id in (select id from people);
    delete from public.articles where slug like 'e2e-probe-%';
    delete from public.listings where slug like 'e2e-probe-%';
    delete from public.organizations where slug like 'e2e-probe-%';
    delete from private.slug_history where slug like 'e2e-probe-%';
    delete from auth.users where id in (select id from people);
    -- The one place that removes audit entries: those about test records.
    alter table public.admin_audit_events disable trigger append_only;
    delete from public.admin_audit_events
      where actor_id in (select id from people) or entity_id in (select id from things);
    alter table public.admin_audit_events enable trigger append_only;
    commit;`);
  await fetch("http://127.0.0.1:54324/api/v1/search?query=to%3Aprobe.test", {
    method: "DELETE",
  });
}
