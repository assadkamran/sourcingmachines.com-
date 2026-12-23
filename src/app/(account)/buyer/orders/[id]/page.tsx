import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/forms/action-form";
import { MarkRead } from "@/components/notifications/read";
import { PaymentWait } from "@/components/orders/payment-wait";
import {
  OrderFacts,
  PretendNotice,
  ShippingAddress,
} from "@/components/orders/order-facts";
import { linkStyles, PageHeading, Panel, Status } from "@/components/ui/panels";
import { cancelOwnOrder, payOrder } from "@/features/orders/actions";
import { findOwnOrder } from "@/features/orders/queries";
import { requireUser } from "@/lib/auth/session";
import { isSelling } from "@/lib/payments/provider";

export const metadata = { title: "Order" };

const explanations = {
  awaiting_payment: "Not paid yet. The product is held for you for 40 minutes.",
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
  searchParams,
}: PageProps<"/buyer/orders/[id]">) {
  const { supabase, user } = await requireUser("/buyer/orders");
  const order = await findOwnOrder(supabase, user.id, (await params).id);
  if (!order) notFound();
  const { status } = order;
  // Back from the payment page. The address proves nothing, so this only waits.
  const isWaiting =
    status === "awaiting_payment" && (await searchParams).paid === "1";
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
          {isWaiting
            ? "Thank you. We are waiting for the payment service to confirm your payment. This page updates by itself."
            : status === "cancelled"
              ? cancellations[order.cancelled_by ?? ""]
              : order.refund_requested_at && status !== "refunded"
                ? "A refund was started for this order."
                : explanations[status]}
        </p>
        {isWaiting && <PaymentWait />}
        {status === "awaiting_payment" && !isWaiting && (
          <div className="flex flex-wrap items-start gap-4">
            {isSelling() && (
              <ActionForm
                key="pay"
                action={payOrder.bind(null, order.id)}
                submitLabel="Pay now"
                pendingLabel="Opening the payment page"
              />
            )}
            <ActionForm
              key="cancel"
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
