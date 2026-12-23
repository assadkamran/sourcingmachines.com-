import Link from "next/link";
import {
  activeFilters,
  contains,
  Filters,
  quietLabel,
  searchBox,
  textParam,
} from "@/components/admin/filters";
import { ListCard, statusTabs, Tabs } from "@/components/admin/workspace";
import { SelectField, TextField } from "@/components/forms/fields";
import {
  formatDay,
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

  const countResults = await Promise.all(
    rfqStatuses.map((value) =>
      supabase
        .from("rfqs")
        .select("id", { count: "exact", head: true })
        .eq("status", value),
    ),
  );
  const counts = countResults.map((result) => {
    if (result.error) throw result.error;
    return result.count ?? 0;
  });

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
      <ListCard>
        <Tabs
          label="Status"
          className="px-4"
          tabs={statusTabs("/admin/rfqs", rfqStatuses, status, counts)}
        />
        <Filters path="/admin/rfqs" isActive={Object.keys(filters).length > 0}>
          {status && <input type="hidden" name="status" value={status} />}
          <TextField
            name="q"
            label="Reference or machine"
            placeholder="Reference or machine"
            type="search"
            className={searchBox}
            defaultValue={q}
          />
          <SelectField
            name="supplier"
            label="Supplier"
            className={quietLabel}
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
            "Sent",
            "Last message",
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
              <td className="whitespace-nowrap">{formatDay(rfq.created_at)}</td>
              <td className="whitespace-nowrap">
                {formatDay(rfq.last_message_at)}
              </td>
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
      </ListCard>
    </>
  );
}
