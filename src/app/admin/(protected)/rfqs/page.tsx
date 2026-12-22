import Link from "next/link";
import { SelectField } from "@/components/forms/fields";
import {
  formatDate,
  linkStyles,
  PageHeading,
  Pager,
  pageFrom,
  PAGE_SIZE,
  Status,
  Table,
} from "@/components/ui/panels";
import { buttonStyles } from "@/components/ui/button-styles";
import { requireAdmin } from "@/lib/auth/admin";
import { rfqStatuses } from "@/lib/validation/admin";

export const metadata = { title: "Quote requests" };

export default async function AdminRfqsPage({
  searchParams,
}: PageProps<"/admin/rfqs">) {
  const { supabase } = await requireAdmin();
  const params = await searchParams;
  const status = rfqStatuses.find((value) => value === params.status);
  const page = pageFrom(params.page);

  let query = supabase
    .from("rfqs")
    .select(
      "id, reference, listing_title, status, created_at, organizations(name)",
      { count: "exact" },
    )
    .order("created_at", { ascending: false })
    .order("id")
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (status) query = query.eq("status", status);
  const { data, error, count } = await query;
  if (error) throw error;

  return (
    <>
      <PageHeading title="Quote requests" />
      <form className="mb-5 flex flex-wrap items-end gap-4">
        <SelectField
          name="status"
          label="Status"
          defaultValue={status ?? ""}
          className="w-56"
        >
          <option value="">Any status</option>
          {rfqStatuses.map((value) => (
            <option key={value}>{value}</option>
          ))}
        </SelectField>
        <button type="submit" className={buttonStyles("outline")}>
          Filter
        </button>
      </form>
      <Table
        label="Quote requests"
        columns={["Reference", "Machine", "Supplier", "Sent (UTC)", "Status"]}
        isEmpty={data.length === 0}
        emptyText="No quote requests match."
      >
        {data.map((rfq) => (
          <tr key={rfq.id}>
            <td>
              <Link href={`/admin/rfqs/${rfq.id}`} className={linkStyles}>
                {rfq.reference}
              </Link>
            </td>
            <td>{rfq.listing_title}</td>
            <td>{rfq.organizations.name}</td>
            <td>{formatDate(rfq.created_at)}</td>
            <td>
              <Status value={rfq.status} />
            </td>
          </tr>
        ))}
      </Table>
      <Pager
        page={page}
        total={count ?? 0}
        path="/admin/rfqs"
        params={status ? { status } : {}}
      />
    </>
  );
}
