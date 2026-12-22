import Link from "next/link";
import { formatDate, linkStyles, Status, Table } from "@/components/ui/panels";
import type { listReceivedRfqs, listSentRfqs } from "@/features/rfqs/service";
import { countryName } from "@/lib/utils/format-listing";

type Rfqs = Awaited<
  ReturnType<typeof listSentRfqs | typeof listReceivedRfqs>
>["rfqs"];

type RfqTableProps = {
  side: "buyer" | "supplier";
  label: string;
  emptyText: string;
  rfqs: Rfqs;
};

const isFinished = (status: string) =>
  status === "closed" || status === "cancelled";

export function RfqTable({ side, label, emptyText, rfqs }: RfqTableProps) {
  const other = side === "buyer" ? "supplier" : "buyer";
  return (
    <Table
      label={label}
      columns={[
        "Request",
        side === "buyer" ? "Supplier" : "Buyer",
        "Quantity",
        "Status",
        "Latest message",
      ]}
      isEmpty={rfqs.length === 0}
      emptyText={emptyText}
    >
      {rfqs.map((rfq) => (
        <tr key={rfq.id}>
          <td className="break-words">
            <Link href={`/${side}/rfqs/${rfq.id}`} className={linkStyles}>
              {rfq.listing_title}
            </Link>
            <br />
            <span className="text-sm text-ink-soft">{rfq.reference}</span>
          </td>
          <td className="break-words">
            {side === "buyer"
              ? rfq.parties?.supplier_name
              : (rfq.parties?.buyer_company ?? rfq.parties?.buyer_name)}
            {side === "supplier" && (
              <>
                <br />
                <span className="text-sm text-ink-soft">
                  To {countryName(rfq.destination_country)}
                </span>
              </>
            )}
          </td>
          <td>{rfq.quantity}</td>
          <td>
            <Status value={rfq.status} />
          </td>
          <td>
            {!isFinished(rfq.status) && rfq.last_message_by === other ? (
              <strong className="font-semibold">Your turn to reply</strong>
            ) : isFinished(rfq.status) ? (
              "Finished"
            ) : (
              `Waiting for the ${other}`
            )}
            <br />
            <span className="text-sm text-ink-soft">
              {formatDate(rfq.last_message_at)} UTC
            </span>
          </td>
        </tr>
      ))}
    </Table>
  );
}
