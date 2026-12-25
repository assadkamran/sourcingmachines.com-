import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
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
import { ArticleSection } from "@/components/articles/article-list";
import { getCategoryArticles } from "@/features/articles/queries";
import { ResultsLayout } from "@/components/listings/results-layout";
import { Breadcrumbs } from "@/components/navigation/breadcrumbs";
import {
  getAllCategories,
  getCategoryBySlug,
} from "@/features/categories/queries";
import type { Category } from "@/features/categories/types";
import { parseMachineSearch } from "@/features/listings/parse-search";
import { searchListings } from "@/features/listings/queries";
import { isRefined, pageMetadata } from "@/lib/seo";
import { toSearchParams } from "@/lib/validation/machine-search";

async function getParent({ parentId }: Category) {
  return (await getAllCategories()).find(({ id }) => id === parentId);
}

export async function generateMetadata({
  params,
  searchParams,
}: PageProps<"/categories/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const category = await getCategoryBySlug(slug);
  if (!category) notFound();
  const parent = await getParent(category);
  // Two main categories can each have a "Conveyors", so name the parent too.
  const title = parent ? `${category.name}: ${parent.name}` : category.name;
  return pageMetadata({
    title,
    description:
      category.description ||
      `${title}. Browse machinery from suppliers worldwide, compare condition, location and specifications, and request a quote.`,
    search: { title: category.seoTitle, description: category.seoDescription },
    path: `/categories/${category.slug}`,
    image: category.image ?? undefined,
    index: !isRefined(Object.keys(await searchParams)),
  });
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

async function CategoryArticles({ category }: { category: Category }) {
  return (
    <ArticleSection
      title={`Articles about ${category.name}`}
      articles={await getCategoryArticles(category.id)}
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
  const parent = await getParent(category);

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
            <Breadcrumbs
              isOnMachine
              items={[
                { name: "Machinery", path: "/machines" },
                ...(parent ? [parent] : []),
                category,
              ].map((item) =>
                "path" in item
                  ? item
                  : { name: item.name, path: `/categories/${item.slug}` },
              )}
            />
            <h1 className="mt-3 text-3xl leading-tight font-bold tracking-tight text-balance sm:text-4xl">
              {category.name}
            </h1>
            <p className="mt-3 max-w-[56ch] text-lg leading-relaxed text-machine-soft">
              {category.description}
            </p>
            {category.subcategories.length > 0 && (
              <ul
                aria-label="Subcategories"
                className="mt-4 flex flex-wrap gap-x-5"
              >
                {category.subcategories.map(({ slug, name }) => (
                  <li key={slug}>
                    <Link
                      href={`/categories/${slug}`}
                      className="inline-block py-1 underline decoration-machine-line underline-offset-4 hover:decoration-white"
                    >
                      {name}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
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
      <Suspense>
        <CategoryArticles category={category} />
      </Suspense>
    </>
  );
}
