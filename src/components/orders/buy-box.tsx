import Link from "next/link";
import { buttonStyles } from "@/components/ui/button-styles";
import type { ListingOffer } from "@/features/listings/types";
import { countryName, formatMoney } from "@/lib/utils/format-listing";

export function BuyBox({ slug, offer }: { slug: string; offer: ListingOffer }) {
  const rows = [
    {
      label: "Shipping",
      value: offer.shipping
        ? formatMoney(offer.shipping, offer.currency)
        : "Free",
    },
    { label: "Delivery time", value: offer.deliveryTime },
    { label: "Taxes and duties", value: offer.taxNote },
    { label: "Returns", value: offer.returnsPolicy },
  ];
  return (
    <section
      aria-labelledby="buy-heading"
      className="mt-8 rounded-plate border border-line bg-white p-5 sm:p-6"
    >
      <h2 id="buy-heading" className="sr-only">
        Buy this product
      </h2>
      <p className="text-2xl font-bold">
        {formatMoney(offer.price, offer.currency)}
      </p>
      <p className="mt-1 font-semibold">
        {offer.isAvailable ? "In stock" : "Not available now"}
      </p>
      <dl className="mt-4 grid gap-x-6 gap-y-2 break-words sm:grid-cols-[9rem_1fr]">
        {rows.map(({ label, value }) => (
          <div key={label} className="contents">
            <dt className="text-ink-soft">{label}</dt>
            <dd className="whitespace-pre-line">{value}</dd>
          </div>
        ))}
      </dl>
      <details className="mt-3">
        <summary className="min-h-6 cursor-pointer font-semibold">
          Countries we send it to ({offer.countries.length})
        </summary>
        <p className="mt-1">{offer.countries.map(countryName).join(", ")}</p>
      </details>
      <p className="mt-4 text-ink-soft">
        Sold by SourcingMachines. Test shop: no money is taken and nothing is
        sent.
      </p>
      {offer.isAvailable && (
        <Link
          href={`/checkout/${slug}`}
          className={buttonStyles("machine", "mt-4 w-full")}
        >
          Buy now
        </Link>
      )}
    </section>
  );
}
