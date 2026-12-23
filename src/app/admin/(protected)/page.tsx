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
  formatDay,
  linkStyles,
  PageHeading,
  Panel,
  Table,
} from "@/components/ui/panels";
import { requireAdmin } from "@/lib/auth/admin";

const WAITING_SHOWN = 8;

export default async function AdminOverviewPage() {
  const { supabase } = await requireAdmin();
  const count = { count: "exact" } as const;
  const headOnly = { ...count, head: true } as const;
  const [
    published,
    approved,
    listings,
    suppliers,
    rfqs,
    events,
    files,
    links,
    orders,
  ] = await Promise.all([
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
      .limit(6),
    // Uploads and links of approved companies. The others wait with the company.
    supabase
      .from("organization_files")
      .select("organization_id, created_at, organizations!inner(name, status)")
      .eq("wants_public", true)
      .eq("review_status", "pending")
      .eq("organizations.status", "approved")
      .order("created_at")
      .limit(50),
    supabase
      .from("organization_links")
      .select("organization_id, created_at, organizations!inner(name, status)")
      .eq("wants_public", true)
      .eq("review_status", "pending")
      .eq("organizations.status", "approved")
      .order("created_at")
      .limit(50),
    supabase
      .from("orders")
      .select("id, reference, listing_title, status, attention, created_at")
      .or("status.in.(paid,preparing),attention.not.is.null")
      .order("created_at")
      .limit(WAITING_SHOWN),
  ]);
  for (const { error } of [
    published,
    approved,
    listings,
    suppliers,
    rfqs,
    events,
    files,
    links,
    orders,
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
  // One line per company, however many items it has.
  const items = new Map(
    [...(files.data ?? []), ...(links.data ?? [])]
      .toSorted((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
      .map((item) => [item.organization_id, item]),
  );
  const waiting = [
    ...(orders.data ?? []).map((order) => ({
      href: `/admin/orders/${order.id}`,
      title: `${order.reference}, ${order.listing_title}`,
      detail: order.attention
        ? "Check the payment of this order"
        : order.status === "paid"
          ? "Prepare this paid order"
          : "Ship this order",
      since: order.created_at,
    })),
    ...[...items].map(([id, item]) => ({
      href: `/admin/suppliers/${id}?tab=application`,
      title: item.organizations.name,
      detail: "Review files or links for the public page",
      since: item.created_at,
    })),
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
  const [emails, names] = await Promise.all([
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
      <ul className="mb-5 grid grid-cols-2 gap-px overflow-hidden rounded-plate border border-line bg-line xl:grid-cols-5">
        {figures.map(({ label, value, href, isQueue }) => (
          <li
            key={href}
            className="relative bg-white px-5 py-4 hover:bg-shop max-xl:last:col-span-2"
          >
            <p className="flex items-center gap-2 text-2xl font-bold">
              {value ?? 0}
              {isQueue && Boolean(value) && (
                <span
                  aria-hidden="true"
                  className="size-2.5 rounded-full bg-signal"
                />
              )}
            </p>
            {/* The whole box can be clicked. */}
            <Link
              href={href}
              className="text-ink-soft after:absolute after:inset-0 hover:text-ink"
            >
              {label}
            </Link>
          </li>
        ))}
      </ul>
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <section className="list-card min-w-0 rounded-plate border border-line bg-white">
          <h2 className="border-b border-line px-5 py-4 text-xl font-bold">
            Needs attention
          </h2>
          <Table
            label="Needs attention"
            columns={["Item", "What to do", "Waiting since"]}
            isEmpty={waiting.length === 0}
            emptyText="Nothing is waiting for you or for a supplier."
          >
            {waiting.map(({ href, title, detail, since }) => (
              <tr key={href}>
                <td>
                  <Link href={href} className={linkStyles}>
                    {title}
                  </Link>
                </td>
                <td>{detail}</td>
                <td className="whitespace-nowrap">{formatDay(since)}</td>
              </tr>
            ))}
          </Table>
        </section>
        <Panel title="Recent activity">
          {recent.length === 0 ? (
            <p>No changes recorded yet.</p>
          ) : (
            <ol className="divide-y divide-line border-t border-line">
              {recent.map((event) => {
                const item = names.get(event.entity_id);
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
