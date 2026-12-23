import Link from "next/link";
import { ListingPicture } from "@/components/listings/listing-picture";
import { buttonStyles } from "@/components/ui/button-styles";
import type { Listing } from "@/features/listings/types";
import {
  formatCondition,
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

        {/* Location and specifications are on the product's own page. */}
        <dl className="mt-4 flex justify-between gap-4 border-y border-line py-2 text-[0.9375rem]">
          <dt className="text-ink-soft">Condition</dt>
          <dd className="font-medium">{formatCondition(listing.condition)}</dd>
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
