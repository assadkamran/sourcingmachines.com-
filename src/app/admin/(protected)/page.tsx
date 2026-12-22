import Link from "next/link";
import { linkStyles, PageHeading } from "@/components/ui/panels";
import { requireAdmin } from "@/lib/auth/admin";

export default async function AdminOverviewPage() {
  const { supabase } = await requireAdmin();
  const count = { count: "exact", head: true } as const;
  const results = await Promise.all([
    supabase.from("listings").select("id", count).eq("status", "submitted"),
    supabase.from("organizations").select("id", count).eq("status", "pending"),
    supabase.from("rfqs").select("id", count).eq("status", "open"),
  ]);
  for (const { error } of results) if (error) throw error;
  const [listings, suppliers, rfqs] = results.map((result) => result.count);
  const queues = [
    {
      label: "Listings to review",
      value: listings,
      href: "/admin/listings?status=submitted",
    },
    {
      label: "Suppliers to review",
      value: suppliers,
      href: "/admin/suppliers?status=pending",
    },
    {
      label: "Quote requests without a reply",
      value: rfqs,
      href: "/admin/rfqs?status=open",
    },
  ];

  return (
    <>
      <PageHeading title="Overview" />
      <ul className="grid gap-4 md:grid-cols-3">
        {queues.map(({ label, value, href }) => (
          <li
            key={href}
            className="rounded-plate border border-line bg-white p-5"
          >
            <p className="text-4xl font-bold tabular-nums">{value ?? 0}</p>
            <Link href={href} className={linkStyles}>
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
