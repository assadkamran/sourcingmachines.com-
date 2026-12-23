import Link from "next/link";
import { RecordResults } from "@/components/analytics/visit-recorder";
import { ListingCard } from "@/components/listings/listing-card";
import { Pagination } from "@/components/listings/pagination";
import { buttonStyles } from "@/components/ui/button-styles";
import type { ListingPage } from "@/features/listings/types";

type ListingResultsProps = {
  results: ListingPage;
  path: string;
  params?: Record<string, string | undefined>;
  query?: string;
  categoryName?: string;
};

const resultsGrid = "mt-6 grid gap-6 sm:grid-cols-2 xl:grid-cols-3";

export function ListingResults({
  results: { listings, total, page, pageCount },
  path,
  params,
  query,
  categoryName,
}: ListingResultsProps) {
  // Only the first page: turning pages is not another search.
  const record = (
    <RecordResults
      shown={listings.map(({ slug }) => slug)}
      search={page === 1 ? (query ?? "") : ""}
      total={total}
    />
  );
  const scope = `${query ? ` for “${query}”` : ""}${categoryName ? ` in ${categoryName}` : ""}`;

  if (listings.length === 0) {
    return (
      <div className="rounded-plate border border-line bg-shop px-6 py-10 sm:px-10">
        {record}
        <p role="status" className="sr-only">
          No listings{scope}
        </p>
        <h2 className="text-2xl font-bold break-words">No listings{scope}</h2>
        <p className="mt-3 max-w-[56ch] leading-relaxed text-ink-soft">
          Check the spelling, try a broader word such as “lathe” or “conveyor”,
          clear a filter, or search every category.
        </p>
        <Link href="/machines" className={buttonStyles("outline", "mt-6")}>
          View all machinery
        </Link>
      </div>
    );
  }

  return (
    <>
      {record}
      <p role="status" className="sr-only">
        {total} {total === 1 ? "listing" : "listings"}
        {scope}
      </p>
      <h2 className="text-xl font-bold break-words">
        {total} {total === 1 ? "listing" : "listings"}
        {scope}
      </h2>
      {listings.some(({ isDemo }) => isDemo) && (
        <p className="mt-1 text-ink-soft">
          Listings marked as demo are fictional and shown as drawings.
        </p>
      )}
      <ul className={resultsGrid}>
        {listings.map((listing) => (
          <li key={listing.slug}>
            <ListingCard listing={listing} />
          </li>
        ))}
      </ul>
      <Pagination
        page={page}
        pageCount={pageCount}
        path={path}
        params={params}
      />
    </>
  );
}

export function ListingResultsSkeleton() {
  return (
    <div>
      <p role="status" className="text-xl font-bold">
        Loading listings
      </p>
      <div aria-hidden="true" className={resultsGrid}>
        {Array.from({ length: 6 }, (_, index) => (
          <div
            key={index}
            className="h-[34rem] animate-pulse rounded-plate bg-shop motion-reduce:animate-none"
          />
        ))}
      </div>
    </div>
  );
}
