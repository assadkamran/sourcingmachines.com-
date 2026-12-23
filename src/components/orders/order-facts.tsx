import { formatDate } from "@/components/ui/panels";
import { countryName, formatMoney } from "@/lib/utils/format-listing";
import type { Database } from "@/types/database";

export type Order = Database["public"]["Tables"]["orders"]["Row"];

export const PretendNotice = () => (
  <p className="border-l-4 border-signal bg-white px-4 py-3">
    <strong className="font-semibold">Test shop.</strong> No money is taken and
    nothing is sent.
  </p>
);

const list =
  "grid gap-x-6 gap-y-2 break-words sm:grid-cols-[11rem_1fr] [&_dt]:font-semibold";

// What was bought and for how much. Children are extra rows.
export function OrderFacts({
  order,
  children,
}: {
  order: Order;
  children?: React.ReactNode;
}) {
  const { currency, quantity } = order;
  return (
    <dl className={list}>
      {children}
      <dt>Quantity</dt>
      <dd>{quantity}</dd>
      <dt>Price</dt>
      <dd>
        {formatMoney(order.price * quantity, currency)}
        {quantity > 1 && ` (${formatMoney(order.price, currency)} each)`}
      </dd>
      <dt>Shipping</dt>
      <dd>
        {order.shipping_cost
          ? formatMoney(order.shipping_cost * quantity, currency)
          : "Free"}
      </dd>
      <dt>Total</dt>
      <dd className="font-bold">{formatMoney(order.total ?? 0, currency)}</dd>
      <dt>Taxes and duties</dt>
      <dd>{order.tax_note}</dd>
      <dt>Delivery time</dt>
      <dd>{order.delivery_time}</dd>
      {order.tracking && (
        <>
          <dt>Tracking</dt>
          <dd>{order.tracking}</dd>
        </>
      )}
      <dt>Ordered</dt>
      <dd>{formatDate(order.created_at)} UTC</dd>
      {order.paid_at && (
        <>
          <dt>Paid</dt>
          <dd>{formatDate(order.paid_at)} UTC</dd>
        </>
      )}
      <dt>Returns</dt>
      <dd className="whitespace-pre-line">{order.returns_policy}</dd>
    </dl>
  );
}

export function ShippingAddress({ order }: { order: Order }) {
  return (
    <address className="break-words not-italic">
      {[
        order.ship_name,
        order.ship_company,
        order.ship_address,
        [order.ship_postcode, order.ship_city].filter(Boolean).join(" "),
        order.ship_region,
        countryName(order.ship_country),
        order.ship_phone,
      ]
        .filter(Boolean)
        .map((line, index) => (
          <span key={index} className="block">
            {line}
          </span>
        ))}
    </address>
  );
}
