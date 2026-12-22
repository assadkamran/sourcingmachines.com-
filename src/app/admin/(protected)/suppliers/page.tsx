import Link from "next/link";
import { SelectField } from "@/components/forms/fields";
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
  const page = pageFrom(params.page);

  let query = supabase
    .from("organizations")
    .select(
      "id, name, city, province, status, organization_members(count), listings(count)",
      { count: "exact" },
    )
    .order("name")
    .order("id")
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (status) query = query.eq("status", status);
  const { data, error, count } = await query;
  if (error) throw error;

  return (
    <>
      <PageHeading title="Suppliers">
        <Link href="/admin/suppliers/new" className={buttonStyles("machine")}>
          Add supplier
        </Link>
      </PageHeading>
      <form className="mb-5 flex flex-wrap items-end gap-4">
        <SelectField
          name="status"
          label="Status"
          defaultValue={status ?? ""}
          className="w-56"
        >
          <option value="">Any status</option>
          {statuses.map((value) => (
            <option key={value}>{value}</option>
          ))}
        </SelectField>
        <button type="submit" className={buttonStyles("outline")}>
          Filter
        </button>
      </form>
      <Table
        label="Suppliers"
        columns={["Company", "Location", "Members", "Listings", "Status"]}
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
            </td>
            <td>
              {[supplier.city, supplier.province].filter(Boolean).join(", ")}
            </td>
            <td>{supplier.organization_members[0]?.count ?? 0}</td>
            <td>{supplier.listings[0]?.count ?? 0}</td>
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
        params={status ? { status } : {}}
      />
    </>
  );
}
