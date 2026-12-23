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
import { buttonStyles } from "@/components/ui/button-styles";
import { requireAdmin } from "@/lib/auth/admin";
import { Constants } from "@/types/database";

export const metadata = { title: "Listings" };

const { listing_status: statuses, listing_condition: conditions } =
  Constants.public.Enums;

export default async function AdminListingsPage({
  searchParams,
}: PageProps<"/admin/listings">) {
  const { supabase } = await requireAdmin();
  const params = await searchParams;
  const status = statuses.find((value) => value === params.status);
  const condition = conditions.find((value) => value === params.condition);
  const q = textParam(params.q);
  const page = pageFrom(params.page);
  const [categories, suppliers] = await Promise.all([
    supabase
      .from("categories")
      .select("id, parent_id, name")
      .order("sort_order")
      .order("name"),
    supabase.from("organizations").select("id, name").order("name"),
  ]);
  if (categories.error) throw categories.error;
  if (suppliers.error) throw suppliers.error;
  const category = categories.data.find(({ id }) => id === params.category);
  const supplier = suppliers.data.find(({ id }) => id === params.supplier);

  let query = supabase
    .from("listings")
    .select(
      "id, title, manufacturer, model, condition, status, is_demo, updated_at, organizations(id, name), categories(name)",
      { count: "exact" },
    )
    .order("updated_at", { ascending: false })
    .order("id")
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (status) query = query.eq("status", status);
  if (condition) query = query.eq("condition", condition);
  if (supplier) query = query.eq("organization_id", supplier.id);
  if (category)
    query = query.in(
      "category_id",
      categories.data
        .filter(({ id, parent_id }) => [id, parent_id].includes(category.id))
        .map(({ id }) => id),
    );
  if (q) {
    const named = suppliers.data
      .filter(({ name }) => name.toLowerCase().includes(q.toLowerCase()))
      .slice(0, 100)
      .map(({ id }) => id);
    query = query.or(
      [
        contains(["title", "manufacturer", "model"], q),
        ...(named.length ? [`organization_id.in.(${named.join(",")})`] : []),
      ].join(","),
    );
  }
  const { data, error, count } = await query;
  if (error) throw error;
  const filters = activeFilters({
    q,
    status,
    condition,
    category: category?.id,
    supplier: supplier?.id,
  });

  return (
    <>
      <PageHeading title="Listings">
        <Link href="/admin/listings/new" className={buttonStyles("machine")}>
          Add listing
        </Link>
      </PageHeading>
      <Filters
        path="/admin/listings"
        isActive={Object.keys(filters).length > 0}
      >
        <TextField
          name="q"
          label="Machine or supplier"
          type="search"
          defaultValue={q}
        />
        <SelectField name="status" label="Status" defaultValue={status ?? ""}>
          <option value="">Any status</option>
          {statuses.map((value) => (
            <option key={value} value={value}>
              {value === "approved" ? "approved (published)" : value}
            </option>
          ))}
        </SelectField>
        <SelectField
          name="category"
          label="Category"
          defaultValue={category?.id ?? ""}
        >
          <option value="">Any category</option>
          {categories.data
            .filter(({ parent_id }) => !parent_id)
            .flatMap((parent) => [
              <option key={parent.id} value={parent.id}>
                {parent.name}
              </option>,
              ...categories.data
                .filter(({ parent_id }) => parent_id === parent.id)
                .map(({ id, name }) => (
                  <option key={id} value={id}>
                    {`${parent.name}: ${name}`}
                  </option>
                )),
            ])}
        </SelectField>
        <SelectField
          name="condition"
          label="Condition"
          defaultValue={condition ?? ""}
        >
          <option value="">Any condition</option>
          {conditions.map((value) => (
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
        label="Listings"
        columns={[
          "Title",
          "Supplier",
          "Category",
          "Condition",
          "Updated (UTC)",
          "Status",
        ]}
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
              <p className="text-ink-soft">
                {[listing.manufacturer, listing.model]
                  .filter(Boolean)
                  .join(" ")}
              </p>
            </td>
            <td>
              <Link
                href={`/admin/suppliers/${listing.organizations.id}`}
                className={linkStyles}
              >
                {listing.organizations.name}
              </Link>
            </td>
            <td>{listing.categories.name}</td>
            <td className="capitalize">{listing.condition}</td>
            <td>{formatDate(listing.updated_at)}</td>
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
        params={filters}
      />
    </>
  );
}
