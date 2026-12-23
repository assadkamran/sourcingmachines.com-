import type { Metadata } from "next";
import { Suspense } from "react";
import {
  ListingResults,
  ListingResultsSkeleton,
} from "@/components/listings/listing-results";
import {
  MachineSearch,
  MachineSearchSkeleton,
} from "@/components/listings/machine-search";
import { ResultsLayout } from "@/components/listings/results-layout";
import { getCategoryBySlug } from "@/features/categories/queries";
import { parseMachineSearch } from "@/features/listings/parse-search";
import { searchListings } from "@/features/listings/queries";
import { isRefined, pageMetadata } from "@/lib/seo";
import { toSearchParams } from "@/lib/validation/machine-search";

export async function generateMetadata({
  searchParams,
}: PageProps<"/machines">): Promise<Metadata> {
  return pageMetadata({
    title: "Search machinery",
    description:
      "Search machinery listings by keyword, category, condition, manufacturer, location and price.",
    path: "/machines",
    index: !isRefined(Object.keys(await searchParams)),
  });
}

type SearchProps = Pick<PageProps<"/machines">, "searchParams">;

async function CurrentSearch({ searchParams }: SearchProps) {
  const search = await parseMachineSearch(await searchParams);
  const category = search.categorySlug
    ? await getCategoryBySlug(search.categorySlug)
    : undefined;

  return (
    <MachineSearch
      query={search.query}
      categorySlug={category?.slug}
      condition={search.condition}
      manufacturer={search.manufacturer}
      location={search.location}
      price={search.price}
      showFilters
    />
  );
}

async function SearchResults({ searchParams }: SearchProps) {
  const search = await parseMachineSearch(await searchParams);
  const category = search.categorySlug
    ? await getCategoryBySlug(search.categorySlug)
    : undefined;
  const current = { ...search, categorySlug: category?.slug };
  const results = await searchListings(current);

  return (
    <ListingResults
      results={results}
      path="/machines"
      params={toSearchParams(current)}
      query={search.query}
      categoryName={category?.name}
    />
  );
}

export default function MachinesPage({ searchParams }: PageProps<"/machines">) {
  return (
    <>
      <div data-surface="machine" className="bg-machine text-white">
        <div className="page-width py-10">
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
            Search machinery
          </h1>
          <div className="mt-6">
            <Suspense fallback={<MachineSearchSkeleton showFilters />}>
              <CurrentSearch searchParams={searchParams} />
            </Suspense>
          </div>
        </div>
      </div>
      <ResultsLayout>
        <Suspense fallback={<ListingResultsSkeleton />}>
          <SearchResults searchParams={searchParams} />
        </Suspense>
      </ResultsLayout>
    </>
  );
}
