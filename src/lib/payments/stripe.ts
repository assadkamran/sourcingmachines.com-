import "server-only";

// Stripe's own payment page, in test mode. The buyer types the card there, so no card
// details reach this site. Whether an order is paid comes only from Stripe's signed
// messages, never from the buyer's return.

export type StripeOrder = {
  id: string;
  reference: string;
  listing_title: string;
  quantity: number;
  price: number;
  shipping_cost: number;
  currency: string;
  created_at: string;
};

export class StripeError extends Error {
  constructor(
    message: string,
    readonly code: string | undefined,
  ) {
    super(message);
  }
}

// Set only to try the requests against Stripe's mock server.
const api = process.env.STRIPE_API_BASE ?? "https://api.stripe.com";

export const hasTestKey = () =>
  /^(sk|rk)_test_/.test(process.env.STRIPE_SECRET_KEY ?? "");

// Repeating a request with the same key gives the first answer and does nothing twice.
async function send(
  path: string,
  values: Record<string, string | number>,
  repeatKey?: string,
): Promise<Record<string, unknown>> {
  if (!hasTestKey()) throw new Error("Only a test key of Stripe is allowed");
  const response = await fetch(`${api}/v1/${path}`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}`,
      "content-type": "application/x-www-form-urlencoded",
      "stripe-version": "2026-12-16.endive",
      ...(repeatKey && { "idempotency-key": repeatKey }),
    },
    body: new URLSearchParams(
      Object.entries(values).map(([key, value]) => [key, String(value)]),
    ),
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  });
  const body = await response.json();
  if (!response.ok)
    throw new StripeError(
      body.error?.message ?? `Stripe answered ${response.status}`,
      body.error?.code,
    );
  return body;
}

const cents = (amount: number) => Math.round(amount * 100);

// The same order always gives the same page. The product is held for 40 minutes, and the
// page closes a little earlier.
async function openPage(order: StripeOrder, origin: string) {
  const line = (index: number, name: string, amount: number) => ({
    [`line_items[${index}][quantity]`]: order.quantity,
    [`line_items[${index}][price_data][currency]`]:
      order.currency.toLowerCase(),
    [`line_items[${index}][price_data][unit_amount]`]: cents(amount),
    [`line_items[${index}][price_data][product_data][name]`]: name,
  });
  const orderPage = `${origin}/buyer/orders/${order.id}`;
  return send(
    "checkout/sessions",
    {
      mode: "payment",
      "allowed_payment_method_types[0]": "card",
      ...line(0, order.listing_title, order.price),
      ...(order.shipping_cost > 0 && line(1, "Shipping", order.shipping_cost)),
      client_reference_id: order.reference,
      "metadata[order_id]": order.id,
      "payment_intent_data[description]": `Order ${order.reference}`,
      "payment_intent_data[metadata][order_id]": order.id,
      expires_at: Math.floor(Date.parse(order.created_at) / 1000) + 38 * 60,
      success_url: `${orderPage}?paid=1`,
      cancel_url: orderPage,
    },
    `order-${order.id}-${origin}`,
  );
}

export async function stripePage(order: StripeOrder, origin: string) {
  const { url } = await openPage(order, origin);
  if (typeof url !== "string") throw new Error("Stripe gave no payment page");
  return url;
}

// So nobody pays for a cancelled order. Stripe refuses it when the buyer already paid.
export async function closeStripePage(order: StripeOrder, origin: string) {
  const { id } = await openPage(order, origin);
  await send(`checkout/sessions/${id}/expire`, {});
}

// Always the full amount, once. Stripe's message says when it is done.
export const refundStripe = (orderId: string, payment: string) =>
  send("refunds", { payment_intent: payment }, `refund-${orderId}`);
