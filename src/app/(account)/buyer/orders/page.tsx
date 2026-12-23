import Link from "next/link";
import { OrderTable } from "@/components/orders/order-table";
import { buttonStyles } from "@/components/ui/button-styles";
import { PageHeading, Pager, pageFrom } from "@/components/ui/panels";
import { listOwnOrders } from "@/features/orders/queries";
import { requireUser } from "@/lib/auth/session";

export const metadata = { title: "Your orders" };

export default async function BuyerOrdersPage({
  searchParams,
}: PageProps<"/buyer/orders">) {
  const { supabase, user } = await requireUser("/buyer/orders");
  const page = pageFrom((await searchParams).page);
  const { orders, total } = await listOwnOrders(supabase, user.id, { page });
  return (
    <>
      <PageHeading title="Your orders">
        <Link href="/machines" className={buttonStyles("machine")}>
          Browse machinery
        </Link>
      </PageHeading>
      <OrderTable
        orders={orders}
        path="/buyer/orders"
        emptyText="You have not ordered anything."
      />
      <Pager page={page} total={total} path="/buyer/orders" />
    </>
  );
}
