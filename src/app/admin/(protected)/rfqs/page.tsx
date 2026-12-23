import Link from "next/link";
import {
  activeFilters,
  contains,
  Filters,
  textParam,
} from "@/components/admin/filters";
import { SelectField, TextField } from "@/components/forms/fields";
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
import { requireAdmin } from "@/lib/auth/admin";
import { rfqStatuses } from "@/lib/validation/admin";

export const metadata = { title: "Quote requests" };

export default async function AdminRfqsPage({
  searchParams,
}: PageProps<"/admin/rfqs">) {
  const { supabase } = await requireAdmin();
  const params = await searchParams;
  const status = rfqStatuses.find((value) => value === params.status);
  const q = textParam(params.q);
  const page = pageFrom(params.page);
  const suppliers = await supabase
    .from("organizations")
    .select("id, name")
    .order("name");
  if (suppliers.error) throw suppliers.error;
  const supplier = suppliers.data.find(({ id }) => id === params.supplier);
  const filters = activeFilters({ q, status, supplier: supplier?.id });

  let query = supabase
    .from("rfqs")
    .select(
      "id, reference, listing_title, status, created_at, last_message_at, organizations(name)",
      { count: "exact" },
    )
    .order("created_at", { ascending: false })
    .order("id")
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (status) query = query.eq("status", status);
  if (supplier) query = query.eq("organization_id", supplier.id);
  if (q) query = query.or(contains(["reference", "listing_title"], q));
  const { data, error, count } = await query;
  if (error) throw error;

  return (
    <>
      <PageHeading title="Quote requests" />
      <Filters path="/admin/rfqs" isActive={Object.keys(filters).length > 0}>
        <TextField
          name="q"
          label="Reference or machine"
          type="search"
          defaultValue={q}
        />
        <SelectField name="status" label="Status" defaultValue={status ?? ""}>
          <option value="">Any status</option>
          {rfqStatuses.map((value) => (
            <option key={value}>{value}</option>
          ))}
        </SelectField>
        <SelectField
          name="supplier"
          label="Supplier"
          defaultValue={supplier?.id ?? ""}
        >
          <option value="">Any supplier</option>
          {suppliers.data.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </SelectField>
      </Filters>
      <Table
        label="Quote requests"
        columns={[
          "Reference",
          "Machine",
          "Supplier",
          "Sent (UTC)",
          "Last message (UTC)",
          "Status",
        ]}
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
            <td>{formatDate(rfq.last_message_at)}</td>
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
        params={filters}
      />
    </>
  );
}
