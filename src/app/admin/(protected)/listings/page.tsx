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

  const countResults = await Promise.all(
    statuses.map((value) =>
      supabase
        .from("listings")
        .select("id", { count: "exact", head: true })
        .eq("status", value),
    ),
  );
  const counts = countResults.map((result) => {
    if (result.error) throw result.error;
    return result.count ?? 0;
  });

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
      <ListCard>
        <Tabs
          label="Status"
          className="px-4"
          tabs={statusTabs("/admin/listings", statuses, status, counts)}
        />
        <Filters
          path="/admin/listings"
          isActive={Object.keys(filters).length > 0}
        >
          {status && <input type="hidden" name="status" value={status} />}
          <TextField
            name="q"
            label="Machine or supplier"
            placeholder="Machine or supplier"
            type="search"
            className={searchBox}
            defaultValue={q}
          />
          <SelectField
            name="category"
            label="Category"
            className={quietLabel}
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
            className={quietLabel}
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
          label="Listings"
          columns={[
            "Machine",
            "Supplier",
            "Category",
            "Condition",
            "Updated",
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
              <td className="whitespace-nowrap">
                {formatDay(listing.updated_at)}
              </td>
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
      </ListCard>
    </>
  );
}
