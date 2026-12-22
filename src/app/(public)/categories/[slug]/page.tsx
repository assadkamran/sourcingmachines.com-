import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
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
import { toSearchParams } from "@/lib/validation/machine-search";

export async function generateMetadata({
  params,
}: PageProps<"/categories/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const category = await getCategoryBySlug(slug);
  if (!category) notFound();
  return {
    title: category.name,
    description: category.description || undefined,
  };
}

export const instant = false;

type CategorySearchProps = {
  slug: string;
  searchParams: PageProps<"/categories/[slug]">["searchParams"];
};

async function CategorySearch({ slug, searchParams }: CategorySearchProps) {
  const search = await parseMachineSearch(await searchParams);
  return (
    <MachineSearch
      query={search.query}
      categorySlug={slug}
      condition={search.condition}
      manufacturer={search.manufacturer}
      location={search.location}
      price={search.price}
      action={`/categories/${slug}`}
      showFilters
      lockCategory
    />
  );
}

async function CategoryResults({ slug, searchParams }: CategorySearchProps) {
  const category = await getCategoryBySlug(slug);
  if (!category) notFound();
  const search = await parseMachineSearch(await searchParams);
  const results = await searchListings({ ...search, categorySlug: slug });

  return (
    <ListingResults
      results={results}
      path={`/categories/${slug}`}
      params={toSearchParams(search)}
      query={search.query}
      categoryName={category.name}
    />
  );
}

export default async function CategoryPage({
  params,
  searchParams,
}: PageProps<"/categories/[slug]">) {
  const { slug } = await params;
  const category = await getCategoryBySlug(slug);
  if (!category) notFound();

  return (
    <>
      <div
        data-surface="machine"
        className="relative bg-machine text-white lg:min-h-80"
      >
        <div className="relative h-44 sm:h-60 lg:absolute lg:inset-y-0 lg:right-0 lg:h-auto lg:w-[36%]">
          {category.image && (
            <Image
              src={category.image.src}
              alt={category.image.alt}
              fill
              preload
              sizes="(width >= 64rem) 36vw, 100vw"
              className="object-cover"
            />
          )}
        </div>
        <div className="relative page-width py-10 lg:py-12">
          <div className="lg:w-[60%]">
            <h1 className="text-3xl leading-tight font-bold tracking-tight text-balance sm:text-4xl">
              {category.name}
            </h1>
            <p className="mt-3 max-w-[56ch] text-lg leading-relaxed text-machine-soft">
              {category.description}
            </p>
            <div className="mt-7">
              <Suspense fallback={<MachineSearchSkeleton showFilters />}>
                <CategorySearch slug={slug} searchParams={searchParams} />
              </Suspense>
            </div>
          </div>
        </div>
      </div>
      <ResultsLayout activeCategorySlug={category.slug}>
        <Suspense fallback={<ListingResultsSkeleton />}>
          <CategoryResults slug={slug} searchParams={searchParams} />
        </Suspense>
      </ResultsLayout>
    </>
  );
}
