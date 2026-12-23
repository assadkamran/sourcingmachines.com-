import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ActionForm } from "@/components/forms/action-form";
import { PretendNotice } from "@/components/orders/order-facts";
import { linkStyles, PageHeading, Panel } from "@/components/ui/panels";
import { cancelOwnOrder, pretendPayment } from "@/features/orders/actions";
import { findOwnOrder } from "@/features/orders/queries";
import { requireUser } from "@/lib/auth/session";
import { paymentMode } from "@/lib/payments/provider";
import { formatMoney } from "@/lib/utils/format-listing";

export const metadata = { title: "Pay" };

// Stands in for the payment service's own page. It never asks for card details.
export default async function PretendPaymentPage({
  params,
}: PageProps<"/checkout/pay/[id]">) {
  const { id } = await params;
  const { supabase, user } = await requireUser("/buyer/orders");
  const order = await findOwnOrder(supabase, user.id, id);
  if (!order || paymentMode() !== "pretend") notFound();
  if (order.status !== "awaiting_payment")
    redirect(`/buyer/orders/${order.id}`);
  const until = new Intl.DateTimeFormat("en-GB", {
    timeStyle: "short",
    timeZone: "UTC",
  }).format(new Date(order.expires_at));

  return (
    <>
      <PageHeading title="Pay for your order" />
      <div className="grid max-w-2xl gap-6">
        <PretendNotice />
        <Panel
          title={formatMoney(order.total ?? 0, order.currency)}
          intro={`${order.listing_title}, order ${order.reference}. Held for you until ${until} UTC.`}
        >
          <p className="mb-5">
            This page stands in for a payment service. A real one would ask for
            your card or bank here. Do not enter card details anywhere on this
            site.
          </p>
          <div className="flex flex-wrap gap-4">
            <ActionForm
              key="pay"
              action={pretendPayment.bind(null, order.id, true)}
              submitLabel="Pretend to pay"
              pendingLabel="Paying"
            />
            <ActionForm
              key="fail"
              action={pretendPayment.bind(null, order.id, false)}
              submitLabel="Pretend it fails"
              variant="outline"
            />
            <ActionForm
              key="cancel"
              action={cancelOwnOrder.bind(null, order.id)}
              submitLabel="Cancel order"
              variant="outline"
              confirmMessage="Cancel this order?"
            />
          </div>
        </Panel>
        <p>
          <Link href={`/buyer/orders/${order.id}`} className={linkStyles}>
            See the order
          </Link>
        </p>
      </div>
    </>
  );
}
