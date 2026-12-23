import Link from "next/link";
import { ListingPicture } from "@/components/listings/listing-picture";
import { buttonStyles } from "@/components/ui/button-styles";
import type { Listing } from "@/features/listings/types";
import {
  formatCondition,
  formatLocation,
  formatMake,
  formatMoney,
  formatPrice,
} from "@/lib/utils/format-listing";

type ListingCardProps = {
  listing: Listing;
  headingLevel?: "h2" | "h3";
  showAction?: boolean;
};

export function ListingCard({
  listing,
  headingLevel: Heading = "h3",
  showAction = true,
}: ListingCardProps) {
  const details = [
    { label: "Condition", value: formatCondition(listing.condition) },
    { label: "Location", value: formatLocation(listing.location) },
    ...listing.specifications.slice(0, 3),
  ];

  return (
    <article className="flex h-full flex-col overflow-hidden rounded-plate border border-line bg-white">
      <div className="relative aspect-[4/3] bg-drawing">
        <ListingPicture
          image={listing.images[0]}
          sizes="(width >= 80rem) 400px, (width >= 40rem) 50vw, 100vw"
        />
        {listing.isDemo && (
          <p className="absolute top-3 left-3 rounded-sm bg-white px-2 py-1 text-sm font-semibold text-ink">
            Demo listing
          </p>
        )}
      </div>

      <div className="flex flex-1 flex-col p-5">
        <Heading className="text-xl leading-snug font-bold">
          <Link href={`/machines/${listing.slug}`} className="hover:underline">
            {listing.title}
          </Link>
        </Heading>
        <p className="mt-1 text-ink-soft">{formatMake(listing)}</p>

        <dl className="mt-4 divide-y divide-line border-y border-line text-[0.9375rem]">
          {details.map(({ label, value }, index) => (
            <div key={index} className="flex justify-between gap-4 py-2">
              <dt className="shrink-0 text-ink-soft">{label}</dt>
              <dd className="text-right font-medium">{value}</dd>
            </div>
          ))}
        </dl>

        <div className="mt-auto pt-5">
          <p className="text-lg font-bold">
            {listing.offer
              ? formatMoney(listing.offer.price, listing.offer.currency)
              : formatPrice(listing.price)}
          </p>
          <p className="text-sm text-ink-soft">
            {listing.offer
              ? "Fixed price, shipping not included. "
              : listing.price.visibility === "indicative" &&
                "Indicative price. "}
            Supplier:{" "}
            <Link
              href={`/suppliers/${listing.supplierSlug}`}
              className="font-medium text-ink underline decoration-line underline-offset-2 hover:decoration-ink"
            >
              {listing.supplierName}
            </Link>
          </p>
          {showAction && (
            <Link
              href={`/machines/${listing.slug}/request-quote`}
              className={buttonStyles("outline", "mt-4 w-full")}
            >
              Request a quote
              <span className="sr-only"> for {listing.title}</span>
            </Link>
          )}
        </div>
      </div>
    </article>
  );
}
