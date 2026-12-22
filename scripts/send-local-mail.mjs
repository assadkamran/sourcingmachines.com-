// Delivers queued notifications to the LOCAL inbox at http://localhost:54324.
// Usage: pnpm mail:local          keep running and deliver every 3 seconds
//        pnpm mail:local --once   deliver what is waiting, then stop
//
// The destination is fixed on purpose: this program cannot send real email.
import { spawnSync } from "node:child_process";
import { setTimeout as wait } from "node:timers/promises";

const INBOX = "http://127.0.0.1:54324/api/v1/send";
const SITE = "http://localhost:3400";
const MAX_ATTEMPTS = 5;

function sql(query, variables = {}) {
  const result = spawnSync(
    "docker",
    [
      ...["exec", "-i", "supabase_db_sourcingmachines"],
      ...["psql", "-U", "postgres", "-qAt", "-v", "ON_ERROR_STOP=1"],
      ...Object.entries(variables).flatMap(([k, v]) => ["-v", `${k}=${v}`]),
    ],
    { input: query, encoding: "utf8" },
  );
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(result.stderr.trim());
  return result.stdout.trim();
}

// Rights are checked again now, not when the message was queued: someone who has
// left the company, or whose company is suspended, gets nothing.
const waiting = `
  select coalesce(json_agg(t), '[]') from (
    select o.id, o.queued_at::text, o.kind, o.decision, o.entity_id, u.email,
      coalesce(l.title, r.listing_title) as title, l.slug, r.reference,
      supplier.name as supplier
    from private.email_outbox o
    join auth.users u on u.id = o.recipient_id
      and u.email_confirmed_at is not null
      and (u.banned_until is null or u.banned_until < now())
    left join public.listings l on o.kind = 'listing_decision' and l.id = o.entity_id
      and exists (select 1 from public.organization_members m
        join public.organizations c on c.id = m.organization_id and c.status = 'approved'
        where m.organization_id = l.organization_id and m.user_id = o.recipient_id)
    left join public.rfqs r on o.kind <> 'listing_decision' and r.id = o.entity_id
      and r.buyer_id = o.recipient_id
    left join public.organizations supplier on supplier.id = r.organization_id
    where o.sent_at is null and o.attempts < ${MAX_ATTEMPTS}
      and coalesce(l.id, r.id) is not null
    order by o.id limit 50) t;`;

const decisions = {
  approved: "was approved and is now public",
  rejected: "was not approved",
  suspended: "was suspended and is no longer public",
  unpublished: "was taken off the public site and is a draft again",
  archived: "was archived",
  restored: "was restored as a draft",
};

// Short on purpose: prices, messages and reasons stay on the site, behind sign-in.
function compose(item) {
  const title = item.title.replace(/\s+/g, " ");
  if (item.kind === "listing_decision")
    return {
      subject: `Your listing "${title}" ${decisions[item.decision]}`,
      text: `An administrator reviewed your listing.\n\n"${title}" ${decisions[item.decision]}.\n\nSign in to read the reason and see the listing:\n${SITE}/supplier/listings/${item.entity_id}`,
    };
  const what = item.kind === "rfq_quote" ? "sent you a quote" : "replied";
  return {
    subject: `${item.supplier.replace(/\s+/g, " ")} ${what} (${item.reference})`,
    text: `${item.supplier} ${what} for your request ${item.reference}, "${title}".\n\nSign in to read it and answer:\n${SITE}/buyer/rfqs/${item.entity_id}`,
  };
}

async function deliver() {
  for (const item of JSON.parse(sql(waiting))) {
    const { subject, text } = compose(item);
    let failure = "";
    try {
      const response = await fetch(INBOX, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          From: { Name: "SourcingMachines", Email: "noreply@localhost" },
          To: [{ Email: item.email }],
          Subject: subject,
          Text: `${text}\n\nYou get this email because of your SourcingMachines account.`,
        }),
        signal: AbortSignal.timeout(5000),
      });
      if (!response.ok) failure = `Inbox answered ${response.status}`;
    } catch (error) {
      failure = String(error.message);
    }
    // queued_at changes when newer news replaces a waiting message. That message
    // then stays in the queue.
    sql(
      `update private.email_outbox set attempts = attempts + 1,
         sent_at = case when :'failure' = '' then now() end,
         last_error = nullif(:'failure', '')
       where id = :id and queued_at = :'queued_at';`,
      { id: item.id, queued_at: item.queued_at, failure },
    );
    // No addresses in the output, so it is safe to paste into a report.
    console.log(
      failure
        ? `Not delivered (${item.kind}): ${failure}`
        : `Delivered: ${item.kind} ${item.reference ?? item.entity_id}`,
    );
  }
  // Delivered entries are of no use after a month.
  sql(
    "delete from private.email_outbox where sent_at < now() - interval '30 days';",
  );
}

if (process.argv.includes("--once")) {
  await deliver();
} else {
  console.log("Delivering to the local inbox at http://localhost:54324");
  console.log("Stop with Ctrl+C.");
  for (;;) {
    try {
      await deliver();
    } catch (error) {
      console.error(`Will try again: ${error.message}`);
    }
    await wait(3000);
  }
}
