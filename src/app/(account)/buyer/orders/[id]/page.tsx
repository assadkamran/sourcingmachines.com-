import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/forms/action-form";
import { MarkRead } from "@/components/notifications/read";
import {
  OrderFacts,
  PretendNotice,
  ShippingAddress,
} from "@/components/orders/order-facts";
import { buttonStyles } from "@/components/ui/button-styles";
import { linkStyles, PageHeading, Panel, Status } from "@/components/ui/panels";
import { cancelOwnOrder } from "@/features/orders/actions";
import { findOwnOrder } from "@/features/orders/queries";
import { requireUser } from "@/lib/auth/session";
import { isSelling, paymentPage } from "@/lib/payments/provider";

export const metadata = { title: "Order" };

const explanations = {
  awaiting_payment: "Not paid yet. The product is held for you for 30 minutes.",
  paid: "Payment received. We will prepare your order.",
  preparing: "We are preparing your order.",
  shipped: "Your order is on its way.",
  delivered: "Your order was delivered.",
  refunded: "Your payment was returned.",
};
const cancellations: Record<string, string> = {
  buyer: "You cancelled this order. Nothing was paid.",
  admin: "We cancelled this order. Nothing was paid.",
  time: "This order was not paid in time, so it was cancelled.",
  replaced:
    "You started a newer order for this product, so this one was cancelled.",
};

export default async function BuyerOrderPage({
  params,
}: PageProps<"/buyer/orders/[id]">) {
  const { supabase, user } = await requireUser("/buyer/orders");
  const order = await findOwnOrder(supabase, user.id, (await params).id);
  if (!order) notFound();
  const { status } = order;
  return (
    <>
      <MarkRead record={order.id} side="buyer" />
      <PageHeading
        title={`Order ${order.reference}`}
        parent={{ href: "/buyer/orders", label: "Your orders" }}
        badge={<Status value={status} />}
      />
      <div className="grid max-w-3xl gap-6">
        <PretendNotice />
        <p role="status" className="text-lg">
          {status === "cancelled"
            ? cancellations[order.cancelled_by ?? ""]
            : order.refund_requested_at && status !== "refunded"
              ? "A refund was started for this order."
              : explanations[status]}
        </p>
        {status === "awaiting_payment" && (
          <div className="flex flex-wrap items-start gap-4">
            {isSelling() && (
              <Link
                href={paymentPage(order.id)}
                className={buttonStyles("machine")}
              >
                Pay now
              </Link>
            )}
            <ActionForm
              action={cancelOwnOrder.bind(null, order.id)}
              submitLabel="Cancel order"
              variant="outline"
              confirmMessage="Cancel this order?"
            />
          </div>
        )}
        <Panel title={order.listing_title}>
          <OrderFacts order={order} />
        </Panel>
        <Panel title="Delivery address">
          <ShippingAddress order={order} />
        </Panel>
        <p>
          Questions about this order?{" "}
          <Link href="/contact" className={linkStyles}>
            Contact us
          </Link>{" "}
          and give the order number.
        </p>
      </div>
    </>
  );
}
