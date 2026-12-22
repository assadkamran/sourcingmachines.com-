import Link from "next/link";
import {
  actorName,
  describeEvent,
  getEmails,
} from "@/components/admin/audit-list";
import {
  formatDate,
  linkStyles,
  PageHeading,
  Pager,
  pageFrom,
  PAGE_SIZE,
  Table,
} from "@/components/ui/panels";
import { requireAdmin } from "@/lib/auth/admin";

export const metadata = { title: "Audit log" };

const pages: Record<string, { label: string; path?: string }> = {
  listing: { label: "Listing", path: "listings" },
  organization: { label: "Supplier", path: "suppliers" },
  category: { label: "Category", path: "categories" },
  rfq: { label: "Quote request", path: "rfqs" },
  admin: { label: "Admin account" },
};

export default async function AdminAuditPage({
  searchParams,
}: PageProps<"/admin/audit">) {
  const { supabase } = await requireAdmin();
  const page = pageFrom((await searchParams).page);
  const { data, error, count } = await supabase
    .from("admin_audit_events")
    .select("*", { count: "exact" })
    .order("id", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (error) throw error;
  const emails = await getEmails(
    supabase,
    data.map(({ actor_id }) => actor_id),
  );

  return (
    <>
      <PageHeading title="Audit log" />
      <Table
        label="Audit log"
        columns={["When (UTC)", "Who", "Item", "Action", "Reason"]}
        isEmpty={data.length === 0}
        emptyText="Nothing has been recorded on this page."
      >
        {data.map((event) => {
          const target = pages[event.entity_type];
          return (
            <tr key={event.id}>
              <td className="whitespace-nowrap">
                {formatDate(event.created_at)}
              </td>
              <td className="break-all">{actorName(event, emails)}</td>
              <td>
                {target?.path ? (
                  <Link
                    href={`/admin/${target.path}/${event.entity_id}`}
                    className={linkStyles}
                  >
                    {target.label}
                  </Link>
                ) : (
                  (target?.label ?? event.entity_type)
                )}
              </td>
              <td>{describeEvent(event)}</td>
              <td className="break-words">{event.reason}</td>
            </tr>
          );
        })}
      </Table>
      <Pager page={page} total={count ?? 0} path="/admin/audit" />
    </>
  );
}
