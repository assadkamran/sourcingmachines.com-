import {
  activeFilters,
  contains,
  Filters,
  searchBox,
  textParam,
} from "@/components/admin/filters";
import { ListCard, statusTabs, Tabs } from "@/components/admin/workspace";
import { TextField } from "@/components/forms/fields";
import { PretendNotice } from "@/components/orders/order-facts";
import { orderColumns, OrderTable } from "@/components/orders/order-table";
import {
  PageHeading,
  Pager,
  pageFrom,
  PAGE_SIZE,
} from "@/components/ui/panels";
import { tidyOrders } from "@/features/orders/queries";
import { requireAdmin } from "@/lib/auth/admin";
import { orderStatuses } from "@/lib/validation/order";

export const metadata = { title: "Orders" };

export default async function AdminOrdersPage({
  searchParams,
}: PageProps<"/admin/orders">) {
  const { supabase } = await requireAdmin();
  const params = await searchParams;
  const status = orderStatuses.find((value) => value === params.status);
  const q = textParam(params.q);
  const page = pageFrom(params.page);
  await tidyOrders(supabase);
  const results = await Promise.all(
    orderStatuses.map((value) =>
      supabase
        .from("orders")
        .select("id", { count: "exact", head: true })
        .eq("status", value),
    ),
  );
  const counts = results.map(({ count, error }) => {
    if (error) throw error;
    return count ?? 0;
  });
  let query = supabase
    .from("orders")
    .select(orderColumns, { count: "exact" })
    .order("created_at", { ascending: false })
    .order("id")
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (status) query = query.eq("status", status);
  if (q)
    query = query.or(contains(["reference", "listing_title", "ship_name"], q));
  const { data, error, count } = await query;
  if (error) throw error;
  const filters = activeFilters({ q, status });

  return (
    <>
      <PageHeading title="Orders" />
      <div className="mb-5">
        <PretendNotice />
      </div>
      <ListCard>
        <Tabs
          label="Status"
          className="px-4"
          tabs={statusTabs("/admin/orders", orderStatuses, status, counts)}
        />
        <Filters
          path="/admin/orders"
          isActive={Object.keys(filters).length > 0}
        >
          {status && <input type="hidden" name="status" value={status} />}
          <TextField
            name="q"
            label="Order, product or name"
            placeholder="Order, product or name"
            type="search"
            className={searchBox}
            defaultValue={q}
          />
        </Filters>
        <OrderTable
          orders={data}
          path="/admin/orders"
          emptyText={
            counts.every((value) => value === 0)
              ? "No orders yet. Open a listing and use its Selling tab to sell it at a fixed price."
              : "No orders match."
          }
        />
        <Pager
          page={page}
          total={count ?? 0}
          path="/admin/orders"
          params={filters}
        />
      </ListCard>
    </>
  );
}
