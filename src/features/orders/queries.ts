import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Order } from "@/components/orders/order-facts";
import { orderColumns } from "@/components/orders/order-table";
import { PAGE_SIZE } from "@/components/ui/panels";
import { idSchema } from "@/lib/validation/admin";
import type { Database } from "@/types/database";

type Client = SupabaseClient<Database>;

// Cancels orders that nobody paid in time, so the lists show the present state.
export async function tidyOrders(supabase: Client) {
  const { error } = await supabase.rpc("tidy_orders");
  if (error) throw error;
}

// Always with the buyer: an administrator can read every order, but here only their own.
export async function listOwnOrders(
  supabase: Client,
  buyerId: string,
  { page = 1, limit = PAGE_SIZE } = {},
) {
  await tidyOrders(supabase);
  const { data, error, count } = await supabase
    .from("orders")
    .select(orderColumns, { count: "exact" })
    .eq("buyer_id", buyerId)
    .order("created_at", { ascending: false })
    .order("id")
    .range((page - 1) * limit, page * limit - 1);
  if (error) throw error;
  return { orders: data, total: count ?? 0 };
}

export async function findOwnOrder(
  supabase: Client,
  buyerId: string,
  orderId: string,
): Promise<Order | null> {
  const id = idSchema.safeParse(orderId);
  if (!id.success) return null;
  await tidyOrders(supabase);
  const { data, error } = await supabase
    .from("orders")
    .select("*")
    .eq("id", id.data)
    .eq("buyer_id", buyerId)
    .maybeSingle();
  if (error) throw error;
  return data;
}
