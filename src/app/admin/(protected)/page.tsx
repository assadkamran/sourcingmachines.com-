import Link from "next/link";
import {
  actorName,
  describeEvent,
  getEmails,
  getItems,
} from "@/components/admin/audit-list";
import { buttonStyles } from "@/components/ui/button-styles";
import {
  formatDate,
  linkStyles,
  PageHeading,
  Panel,
} from "@/components/ui/panels";
import { requireAdmin } from "@/lib/auth/admin";

const WAITING_SHOWN = 8;

export default async function AdminOverviewPage() {
  const { supabase } = await requireAdmin();
  const count = { count: "exact" } as const;
  const headOnly = { ...count, head: true } as const;
  const [published, approved, listings, suppliers, rfqs, events] =
    await Promise.all([
      supabase
        .from("listings")
        .select("id, organizations!inner(status)", headOnly)
        .eq("status", "approved")
        .eq("organizations.status", "approved"),
      supabase
        .from("organizations")
        .select("id", headOnly)
        .eq("status", "approved"),
      supabase
        .from("listings")
        .select("id, title, updated_at, organizations(name)", count)
        .eq("status", "submitted")
        .order("updated_at")
        .limit(WAITING_SHOWN),
      supabase
        .from("organizations")
        .select("id, name, updated_at", count)
        .eq("status", "pending")
        .order("updated_at")
        .limit(WAITING_SHOWN),
      supabase
        .from("rfqs")
        .select(
          "id, reference, listing_title, created_at, organizations(name)",
          count,
        )
        .eq("status", "open")
        .order("created_at")
        .limit(WAITING_SHOWN),
      supabase
        .from("admin_audit_events")
        .select("*")
        .order("id", { ascending: false })
        .limit(8),
    ]);
  for (const { error } of [
    published,
    approved,
    listings,
    suppliers,
    rfqs,
    events,
  ])
    if (error) throw error;

  const figures = [
    {
      label: "Published listings",
      value: published.count,
      href: "/admin/listings?status=approved",
    },
    {
      label: "Approved suppliers",
      value: approved.count,
      href: "/admin/suppliers?status=approved",
    },
    {
      label: "Listings to review",
      value: listings.count,
      href: "/admin/listings?status=submitted",
      isQueue: true,
    },
    {
      label: "Suppliers to review",
      value: suppliers.count,
      href: "/admin/suppliers?status=pending",
      isQueue: true,
    },
    {
      label: "Quote requests without a reply",
      value: rfqs.count,
      href: "/admin/rfqs?status=open",
      isQueue: true,
    },
  ];
  const waiting = [
    ...(listings.data ?? []).map((listing) => ({
      href: `/admin/listings/${listing.id}`,
      title: listing.title,
      detail: `Review this listing from ${listing.organizations.name}`,
      since: listing.updated_at,
    })),
    ...(suppliers.data ?? []).map((supplier) => ({
      href: `/admin/suppliers/${supplier.id}`,
      title: supplier.name,
      detail: "Review this supplier",
      since: supplier.updated_at,
    })),
    ...(rfqs.data ?? []).map((rfq) => ({
      href: `/admin/rfqs/${rfq.id}`,
      title: `${rfq.reference}, ${rfq.listing_title}`,
      detail: `${rfq.organizations.name} has not replied`,
      since: rfq.created_at,
    })),
  ]
    .toSorted((a, b) => Date.parse(a.since) - Date.parse(b.since))
    .slice(0, WAITING_SHOWN);
  const recent = events.data ?? [];
  const [emails, items] = await Promise.all([
    getEmails(
      supabase,
      recent.map(({ actor_id }) => actor_id),
    ),
    getItems(supabase, recent),
  ]);

  return (
    <>
      <PageHeading title="Overview">
        <div className="flex flex-wrap gap-3">
          <Link href="/admin/listings/new" className={buttonStyles("machine")}>
            Add listing
          </Link>
          <Link href="/admin/suppliers/new" className={buttonStyles("outline")}>
            Add supplier
          </Link>
        </div>
      </PageHeading>
      <ul className="grid gap-px overflow-hidden rounded-plate border border-line bg-line grid-cols-2 xl:grid-cols-5">
        {figures.map(({ label, value, href, isQueue }) => (
          <li
            key={href}
            className={`p-5 max-xl:last:col-span-2 ${isQueue && value ? "bg-signal" : "bg-white"}`}
          >
            <p className="text-4xl font-bold tabular-nums">{value ?? 0}</p>
            <Link
              href={href}
              className="mt-1 inline-block font-semibold underline decoration-ink/30 underline-offset-2 hover:decoration-ink"
            >
              {label}
            </Link>
          </li>
        ))}
      </ul>
      <div className="mt-6 grid items-start gap-6 xl:grid-cols-2">
        <Panel title="Needs attention" intro="Longest wait first.">
          {waiting.length === 0 ? (
            <p>Nothing is waiting for you or for a supplier.</p>
          ) : (
            <ul className="divide-y divide-line border-t border-line">
              {waiting.map(({ href, title, detail, since }) => (
                <li key={href} className="py-3 break-words">
                  <Link href={href} className={linkStyles}>
                    {title}
                  </Link>
                  <p>{detail}</p>
                  <p className="text-sm text-ink-soft">
                    Since {formatDate(since)} UTC
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Recent activity">
          {recent.length === 0 ? (
            <p>No changes recorded yet.</p>
          ) : (
            <ol className="divide-y divide-line border-t border-line">
              {recent.map((event) => {
                const item = items.get(event.entity_id);
                return (
                  <li key={event.id} className="py-3 break-words">
                    {item?.href ? (
                      <Link href={item.href} className={linkStyles}>
                        {item.name}
                      </Link>
                    ) : (
                      <span className="font-semibold">{item?.name}</span>
                    )}
                    <p>{describeEvent(event)}</p>
                    <p className="text-sm text-ink-soft">
                      {actorName(event, emails)}, {formatDate(event.created_at)}{" "}
                      UTC
                    </p>
                  </li>
                );
              })}
            </ol>
          )}
          <p className="mt-4">
            <Link href="/admin/audit" className={linkStyles}>
              Open the audit log
            </Link>
          </p>
        </Panel>
      </div>
    </>
  );
}
