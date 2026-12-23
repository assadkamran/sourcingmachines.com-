import "server-only";
import { createHmac, randomUUID } from "node:crypto";
import { createPublicClient } from "@/lib/supabase/public";
import {
  closeStripePage,
  hasTestKey,
  refundStripe,
  type StripeOrder,
  stripePage,
} from "./stripe";

// The payment service: a pretend one that takes no money, or Stripe with test cards.
// Both send signed messages, and the database checks the signature.
// See docs/CHECKOUT_PLAN.md.

const secret = () => process.env.PAYMENTS_PRETEND_SECRET;

export function paymentMode(): "off" | "pretend" | "stripe" {
  const provider = process.env.PAYMENTS_PROVIDER;
  if (provider === "pretend" && secret()) return "pretend";
  if (provider === "stripe" && hasTestKey()) return "stripe";
  return "off";
}

// The database has its own switch. Both must be on before anything can be bought.
export const isSelling = () => paymentMode() !== "off";

export type PaymentOrder = StripeOrder & {
  total: number | null;
  payment_ref: string | null;
};
export const paymentColumns =
  "id, reference, listing_title, quantity, price, shipping_cost, currency, total, status, payment_ref, created_at";

// The only way an order becomes paid or refunded, also for messages from outside.
export async function recordPayment(payload: string, signature: string) {
  const supabase = await createPublicClient();
  return supabase.rpc("record_payment", { payload, signature });
}

export async function pretendEvent(
  type: "payment_succeeded" | "payment_failed" | "refunded",
  order: Pick<PaymentOrder, "id" | "total" | "currency">,
) {
  const key = secret();
  if (paymentMode() !== "pretend" || !key)
    throw new Error("Pretend payments are off");
  const payload = JSON.stringify({
    id: `pretend_${randomUUID()}`,
    type,
    order_id: order.id,
    amount: order.total,
    currency: order.currency,
    created: Math.floor(Date.now() / 1000),
  });
  const signature = createHmac("sha256", key).update(payload).digest("hex");
  const { data, error } = await recordPayment(payload, signature);
  if (error) throw error;
  return data;
}

// Where the buyer pays.
export async function openPayment(order: PaymentOrder, origin: string) {
  return paymentMode() === "stripe"
    ? stripePage(order, origin)
    : `/checkout/pay/${order.id}`;
}

export async function closePayment(order: PaymentOrder, origin: string) {
  if (paymentMode() === "stripe") await closeStripePage(order, origin);
}

// "done" when the money went back already, "asked" when a message will confirm it.
export async function refundPayment(
  order: PaymentOrder,
): Promise<"done" | "asked"> {
  if (paymentMode() === "stripe") {
    // An order from the pretend time has no payment at Stripe.
    if (!order.payment_ref) throw new Error("There is no payment to return");
    await refundStripe(order.id, order.payment_ref);
    return "asked";
  }
  const outcome = await pretendEvent("refunded", order);
  if (outcome !== "refunded") throw new Error(`Refund: ${outcome}`);
  return "done";
}
