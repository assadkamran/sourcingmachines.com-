import Link from "next/link";
import { redirect } from "next/navigation";
import { SelectField } from "@/components/forms/fields";
import { buttonStyles } from "@/components/ui/button-styles";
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
import { getMemberships, requireUser } from "@/lib/auth/session";
import { Constants } from "@/types/database";

export const metadata = { title: "Your listings" };

const statuses = Constants.public.Enums.listing_status;

export default async function SupplierListingsPage({
  searchParams,
}: PageProps<"/supplier/listings">) {
  const { supabase } = await requireUser("/supplier/listings");
  const companies = await getMemberships();
  if (companies.length === 0) redirect("/supplier/onboarding");
  const params = await searchParams;
  const status = statuses.find((value) => value === params.status);
  const company = companies.find(({ id }) => id === params.company);
  const page = pageFrom(params.page);

  let query = supabase
    .from("listings")
    .select("id, title, status, updated_at, organizations(name)", {
      count: "exact",
    })
    // Other companies' published listings are readable too, so name our own.
    .in(
      "organization_id",
      company ? [company.id] : companies.map(({ id }) => id),
    )
    .order("updated_at", { ascending: false })
    .order("id")
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (status) query = query.eq("status", status);
  const { data, error, count } = await query;
  if (error) throw error;

  return (
    <>
      <PageHeading title="Your listings">
        {companies.some((item) => item.status === "approved") && (
          <Link
            href={`/supplier/listings/new${company ? `?company=${company.id}` : ""}`}
            className={buttonStyles("machine")}
          >
            Add listing
          </Link>
        )}
      </PageHeading>
      <form className="mb-5 flex flex-wrap items-end gap-4">
        {companies.length > 1 && (
          <SelectField
            name="company"
            label="Company"
            defaultValue={company?.id ?? ""}
          >
            <option value="">All your companies</option>
            {companies.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </SelectField>
        )}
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
        label="Your listings"
        columns={["Title", "Company", "Status", "Last change (UTC)"]}
        isEmpty={data.length === 0}
        emptyText={status ? "No listings match." : "No listings yet."}
      >
        {data.map((listing) => (
          <tr key={listing.id}>
            <td className="break-words">
              <Link
                href={`/supplier/listings/${listing.id}`}
                className={linkStyles}
              >
                {listing.title}
              </Link>
            </td>
            <td>{listing.organizations.name}</td>
            <td>
              <Status value={listing.status} />
            </td>
            <td>{formatDate(listing.updated_at)}</td>
          </tr>
        ))}
      </Table>
      <Pager
        page={page}
        total={count ?? 0}
        path="/supplier/listings"
        params={{
          ...(company && { company: company.id }),
          ...(status && { status }),
        }}
      />
    </>
  );
}
