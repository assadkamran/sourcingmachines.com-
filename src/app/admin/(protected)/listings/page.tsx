import Link from "next/link";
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

export const metadata = { title: "Listings" };

const statuses = Constants.public.Enums.listing_status;

export default async function AdminListingsPage({
  searchParams,
}: PageProps<"/admin/listings">) {
  const { supabase } = await requireAdmin();
  const params = await searchParams;
  const status = statuses.find((value) => value === params.status);
  const q = typeof params.q === "string" ? params.q.trim().slice(0, 100) : "";
  const page = pageFrom(params.page);

  let query = supabase
    .from("listings")
    .select(
      "id, title, status, is_demo, organizations(name), categories(name)",
      {
        count: "exact",
      },
    )
    .order("updated_at", { ascending: false })
    .order("id")
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (status) query = query.eq("status", status);
  if (q) query = query.ilike("title", `%${q.replace(/[\\%_]/g, "\\$&")}%`);
  const { data, error, count } = await query;
  if (error) throw error;

  return (
    <>
      <PageHeading title="Listings">
        <Link href="/admin/listings/new" className={buttonStyles("machine")}>
          Add listing
        </Link>
      </PageHeading>
      <form
        role="search"
        className="mb-5 grid items-end gap-4 sm:grid-cols-[1fr_14rem_auto]"
      >
        <TextField
          name="q"
          label="Title contains"
          type="search"
          defaultValue={q}
        />
        <SelectField name="status" label="Status" defaultValue={status ?? ""}>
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
        label="Listings"
        columns={["Title", "Supplier", "Category", "Status"]}
        isEmpty={data.length === 0}
        emptyText="No listings match."
      >
        {data.map((listing) => (
          <tr key={listing.id}>
            <td>
              <Link
                href={`/admin/listings/${listing.id}`}
                className={linkStyles}
              >
                {listing.title}
              </Link>
              {listing.is_demo && (
                <span className="text-sm text-ink-soft"> Demo</span>
              )}
            </td>
            <td>{listing.organizations.name}</td>
            <td>{listing.categories.name}</td>
            <td>
              <Status value={listing.status} />
            </td>
          </tr>
        ))}
      </Table>
      <Pager
        page={page}
        total={count ?? 0}
        path="/admin/listings"
        params={{ ...(q && { q }), ...(status && { status }) }}
      />
    </>
  );
}
