import Link from "next/link";
import { notFound } from "next/navigation";
import { AuditHistory, getEmails } from "@/components/admin/audit-list";
import { RecordLayout } from "@/components/admin/workspace";
import { ActionForm } from "@/components/forms/action-form";
import {
  SelectField,
  TextAreaField,
  TextField,
} from "@/components/forms/fields";
import {
  OrderFacts,
  PretendNotice,
  ShippingAddress,
} from "@/components/orders/order-facts";
import {
  linkStyles,
  PageHeading,
  Panel,
  Status,
  statusLabel,
} from "@/components/ui/panels";
import {
  refundOrder,
  setOrderStatus,
  settleOrder,
} from "@/features/orders/actions";
import { tidyOrders } from "@/features/orders/queries";
import { requireAdmin } from "@/lib/auth/admin";
import { idSchema } from "@/lib/validation/admin";
import { nextSteps, refundable } from "@/lib/validation/order";

export const metadata = { title: "Order" };

const Reason = ({ hint }: { hint: string }) => (
  <TextAreaField
    name="reason"
    label="Reason"
    required
    maxLength={2000}
    rows={3}
    hint={hint}
  />
);

export default async function AdminOrderPage({
  params,
}: PageProps<"/admin/orders/[id]">) {
  const { supabase } = await requireAdmin();
  const id = idSchema.safeParse((await params).id);
  if (!id.success) notFound();
  await tidyOrders(supabase);
  const { data: order, error } = await supabase
    .from("orders")
    .select("*, organizations(id, name)")
    .eq("id", id.data)
    .maybeSingle();
  if (error) throw error;
  if (!order) notFound();
  const { status, refund_requested_at: refundAsked } = order;
  const emails = await getEmails(supabase, [order.buyer_id]);
  const steps = refundAsked ? [] : (nextSteps[status] ?? []);

  return (
    <>
      <PageHeading
        title={`Order ${order.reference}`}
        parent={{ href: "/admin/orders", label: "Orders" }}
        badge={<Status value={status} />}
      />
      <RecordLayout
        aside={
          <>
            <Panel title="Status">
              {steps.length > 0 ? (
                <ActionForm
                  key={status}
                  action={setOrderStatus.bind(null, order.id)}
                  submitLabel="Change status"
                  variant="outline"
                >
                  <SelectField
                    name="choice"
                    label="New status"
                    required
                    defaultValue={steps.length === 1 ? steps[0] : ""}
                  >
                    <option value="">Choose</option>
                    {steps.map((value) => (
                      <option key={value} value={value}>
                        {value.charAt(0).toUpperCase() +
                          statusLabel(value).slice(1)}
                      </option>
                    ))}
                  </SelectField>
                  {steps.includes("shipped") && (
                    <TextField
                      name="tracking"
                      label="Carrier and tracking number"
                      maxLength={200}
                      defaultValue={order.tracking ?? ""}
                      hint="Optional. The buyer sees it"
                    />
                  )}
                  <Reason hint="For the audit log. The buyer does not see it" />
                </ActionForm>
              ) : (
                <p>
                  {refundAsked && status !== "refunded"
                    ? "A refund was asked. The payment service has not confirmed it."
                    : "There is no next step for this order."}
                </p>
              )}
            </Panel>
            {refundable.includes(status) && (
              <Panel
                title="Refund"
                intro="Returns the full amount to the buyer."
              >
                <ActionForm
                  action={refundOrder.bind(null, order.id)}
                  submitLabel="Refund order"
                  pendingLabel="Refunding"
                  variant="outline"
                  confirmMessage="Return the full amount to the buyer?"
                >
                  <Reason hint="For the audit log. The buyer does not see it" />
                </ActionForm>
              </Panel>
            )}
            <Panel title="History">
              <AuditHistory
                supabase={supabase}
                entityType="order"
                entityId={order.id}
              />
            </Panel>
          </>
        }
      >
        <PretendNotice />
        {order.attention && (
          <Panel title="Check this payment" intro={order.attention}>
            <ActionForm
              action={settleOrder.bind(null, order.id)}
              submitLabel="Mark as solved"
              variant="outline"
            >
              <Reason hint="What you found and did" />
            </ActionForm>
          </Panel>
        )}
        <Panel title="Order">
          <OrderFacts order={order}>
            <dt>Product</dt>
            <dd>
              <Link
                href={`/admin/listings/${order.listing_id}?tab=selling`}
                className={linkStyles}
              >
                {order.listing_title}
              </Link>
            </dd>
            {order.payment_ref && (
              <>
                <dt>Payment at Stripe</dt>
                <dd>{order.payment_ref}</dd>
              </>
            )}
            <dt>Buy it from</dt>
            <dd>
              <Link
                href={`/admin/suppliers/${order.organizations.id}`}
                className={linkStyles}
              >
                {order.organizations.name}
              </Link>
            </dd>
          </OrderFacts>
        </Panel>
        <Panel title="Buyer and delivery address">
          <p className="mb-3 break-words">{emails.get(order.buyer_id)}</p>
          <ShippingAddress order={order} />
        </Panel>
      </RecordLayout>
    </>
  );
}
