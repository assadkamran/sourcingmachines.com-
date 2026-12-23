import Link from "next/link";
import type { Order } from "@/components/orders/order-facts";
import { formatDay, linkStyles, Status, Table } from "@/components/ui/panels";
import { formatMoney } from "@/lib/utils/format-listing";

export const orderColumns =
  "id, reference, listing_title, total, currency, status, created_at";

export function OrderTable({
  orders,
  path,
  emptyText,
}: {
  orders: Pick<
    Order,
    | "id"
    | "reference"
    | "listing_title"
    | "total"
    | "currency"
    | "status"
    | "created_at"
  >[];
  path: string;
  emptyText: string;
}) {
  return (
    <Table
      label="Orders"
      columns={["Order", "Product", "Total", "Ordered", "Status"]}
      isEmpty={orders.length === 0}
      emptyText={emptyText}
    >
      {orders.map((order) => (
        <tr key={order.id}>
          <td>
            <Link href={`${path}/${order.id}`} className={linkStyles}>
              {order.reference}
            </Link>
          </td>
          <td>{order.listing_title}</td>
          <td className="whitespace-nowrap">
            {formatMoney(order.total ?? 0, order.currency)}
          </td>
          <td className="whitespace-nowrap">{formatDay(order.created_at)}</td>
          <td>
            <Status value={order.status} />
          </td>
        </tr>
      ))}
    </Table>
  );
}
