import "server-only";
import { createHmac, randomUUID } from "node:crypto";
import { createPublicClient } from "@/lib/supabase/public";

// The payment service. Now only a pretend one that takes no money: it signs messages the
// way a real service does, and the database checks the signature. A real service replaces
// the two functions at the end. See docs/CHECKOUT_PLAN.md.

const secret = () => process.env.PAYMENTS_PRETEND_SECRET;

// The database has its own switch. Both must be on before anything can be bought.
export const isSelling = () => Boolean(secret());

export type PaymentOrder = { id: string; total: number; currency: string };

// The only way an order becomes paid or refunded, also for messages from outside.
export async function recordPayment(payload: string, signature: string) {
  const supabase = await createPublicClient();
  return supabase.rpc("record_payment", { payload, signature });
}

export async function pretendEvent(
  type: "payment_succeeded" | "payment_failed" | "refunded",
  order: PaymentOrder,
) {
  const key = secret();
  if (!key) throw new Error("Pretend payments are off");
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
export const paymentPage = (orderId: string) => `/checkout/pay/${orderId}`;

export const refundPayment = (order: PaymentOrder) =>
  pretendEvent("refunded", order);
