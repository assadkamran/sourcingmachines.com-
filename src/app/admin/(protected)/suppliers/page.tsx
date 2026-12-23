import Link from "next/link";
import {
  activeFilters,
  contains,
  Filters,
  textParam,
} from "@/components/admin/filters";
import { SelectField, TextField } from "@/components/forms/fields";
import {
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
import { Constants } from "@/types/database";

export const metadata = { title: "Suppliers" };

const statuses = Constants.public.Enums.organization_status;

export default async function AdminSuppliersPage({
  searchParams,
}: PageProps<"/admin/suppliers">) {
  const { supabase } = await requireAdmin();
  const params = await searchParams;
  const status = statuses.find((value) => value === params.status);
  const q = textParam(params.q);
  const page = pageFrom(params.page);
  const filters = activeFilters({ q, status });

  let query = supabase
    .from("organizations")
    .select(
      "id, name, city, province, status, is_demo, organization_members(role), listings(count), rfqs(count)",
      { count: "exact" },
    )
    .order("name")
    .order("id")
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (status) query = query.eq("status", status);
  if (q) query = query.or(contains(["name", "city", "province"], q));
  const { data, error, count } = await query;
  if (error) throw error;

  return (
    <>
      <PageHeading title="Suppliers">
        <Link href="/admin/suppliers/new" className={buttonStyles("machine")}>
          Add supplier
        </Link>
      </PageHeading>
      <Filters
        path="/admin/suppliers"
        isActive={Object.keys(filters).length > 0}
      >
        <TextField
          name="q"
          label="Company or location"
          type="search"
          defaultValue={q}
        />
        <SelectField name="status" label="Status" defaultValue={status ?? ""}>
          <option value="">Any status</option>
          {statuses.map((value) => (
            <option key={value}>{value}</option>
          ))}
        </SelectField>
      </Filters>
      <Table
        label="Suppliers"
        columns={[
          "Company",
          "Location",
          "People",
          "Listings",
          "Quote requests",
          "Status",
        ]}
        isEmpty={data.length === 0}
        emptyText="No suppliers match."
      >
        {data.map((supplier) => (
          <tr key={supplier.id}>
            <td>
              <Link
                href={`/admin/suppliers/${supplier.id}`}
                className={linkStyles}
              >
                {supplier.name}
              </Link>
              {supplier.is_demo && (
                <span className="text-sm text-ink-soft"> Demo</span>
              )}
            </td>
            <td>
              {[supplier.city, supplier.province].filter(Boolean).join(", ")}
            </td>
            <td>
              {supplier.organization_members.length}
              {!supplier.organization_members.some(
                ({ role }) => role === "owner",
              ) && <p className="text-ink-soft">No owner yet</p>}
            </td>
            <td>{supplier.listings[0]?.count ?? 0}</td>
            <td>{supplier.rfqs[0]?.count ?? 0}</td>
            <td>
              <Status value={supplier.status} />
            </td>
          </tr>
        ))}
      </Table>
      <Pager
        page={page}
        total={count ?? 0}
        path="/admin/suppliers"
        params={filters}
      />
    </>
  );
}
