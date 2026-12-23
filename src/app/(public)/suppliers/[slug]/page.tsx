import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ListingResults } from "@/components/listings/listing-results";
import { Breadcrumbs } from "@/components/navigation/breadcrumbs";
import { buttonStyles } from "@/components/ui/button-styles";
import { getListingsBySupplier } from "@/features/listings/queries";
import { ArticleSection } from "@/components/articles/article-list";
import { getArticles } from "@/features/articles/queries";
import { SupplierActions } from "@/components/suppliers/supplier-actions";
import { SupplierProfile } from "@/components/suppliers/supplier-profile";
import {
  getSupplierBySlug,
  getSupplierExtras,
} from "@/features/organizations/queries";
import { isRefined, pageMetadata } from "@/lib/seo";
import { formatLocation } from "@/lib/utils/format-listing";
import { pageNumber } from "@/lib/validation/machine-search";

export async function generateMetadata({
  params,
  searchParams,
}: PageProps<"/suppliers/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const supplier = await getSupplierBySlug(slug);
  if (!supplier) notFound();
  return pageMetadata({
    title: supplier.name,
    description:
      supplier.summary ||
      `Machinery offered by ${supplier.name}, ${formatLocation(supplier.location)}. See the listings and request a quote.`,
    search: { title: supplier.seoTitle, description: supplier.seoDescription },
    path: `/suppliers/${supplier.slug}`,
    index: !supplier.isDemo && !isRefined(Object.keys(await searchParams)),
  });
}

export const instant = false;

export default async function SupplierPage({
  params,
  searchParams,
}: PageProps<"/suppliers/[slug]">) {
  const { slug } = await params;
  const supplier = await getSupplierBySlug(slug);
  if (!supplier) notFound();

  const page = pageNumber.parse((await searchParams).page);
  const [results, extras, { articles }] = await Promise.all([
    getListingsBySupplier(supplier.id, page),
    getSupplierExtras(supplier.id),
    getArticles({ supplierId: supplier.id, limit: 3 }),
  ]);
  // A quote request is always about one machine.
  const [only] = results.listings;
  const quoteLink =
    results.total === 1 ? `/machines/${only!.slug}/request-quote` : "#products";

  return (
    <>
      <SupplierProfile
        supplier={supplier}
        extras={extras}
        breadcrumbs={
          <Breadcrumbs
            isOnMachine
            items={[
              { name: "Suppliers", path: "/suppliers" },
              { name: supplier.name, path: `/suppliers/${supplier.slug}` },
            ]}
          />
        }
        actions={
          <div className="flex flex-wrap items-center gap-3">
            {results.total > 0 && (
              <Link href={quoteLink} className={buttonStyles("machine")}>
                Request a quote
              </Link>
            )}
            <Suspense>
              <SupplierActions supplier={supplier} />
            </Suspense>
          </div>
        }
      >
        <h2 className="mb-5 text-2xl font-bold tracking-tight">Machinery</h2>
        {results.total > 1 && (
          <p className="mb-5 text-ink-soft">
            To ask for a quote, choose the machine you are interested in.
          </p>
        )}
        <ListingResults
          results={results}
          path={`/suppliers/${supplier.slug}`}
        />
        <Link href="/machines" className={buttonStyles("outline", "mt-10")}>
          Search all machinery
        </Link>
      </SupplierProfile>
      <ArticleSection
        title={`Articles about ${supplier.name}`}
        articles={articles}
      />
    </>
  );
}
