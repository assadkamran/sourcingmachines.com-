import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ListingResults } from "@/components/listings/listing-results";
import { buttonStyles } from "@/components/ui/button-styles";
import { getListingsBySupplier } from "@/features/listings/queries";
import { getSupplierBySlug } from "@/features/organizations/queries";
import { formatLocation } from "@/lib/utils/format-listing";
import { pageNumber } from "@/lib/validation/machine-search";

export async function generateMetadata({
  params,
}: PageProps<"/suppliers/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const supplier = await getSupplierBySlug(slug);
  if (!supplier) notFound();
  return {
    title: supplier.name,
    description: supplier.summary.slice(0, 160) || undefined,
  };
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
  const results = await getListingsBySupplier(supplier.id, page);

  return (
    <>
      <div data-surface="machine" className="bg-machine text-white">
        <div className="page-width py-10 lg:py-12">
          {supplier.isDemo && (
            <p className="text-sm font-semibold text-signal">Demo supplier</p>
          )}
          <h1 className="mt-2 text-3xl leading-tight font-bold tracking-tight text-balance sm:text-4xl">
            {supplier.name}
          </h1>
          <p className="mt-3 text-lg text-machine-soft">
            {formatLocation(supplier.location)}
          </p>
          <p className="mt-5 max-w-[60ch] text-lg leading-relaxed text-machine-soft">
            {supplier.summary}
          </p>
        </div>
      </div>
      <div className="page-width py-10 lg:py-12">
        <ListingResults
          results={results}
          path={`/suppliers/${supplier.slug}`}
        />
        <Link href="/machines" className={buttonStyles("outline", "mt-10")}>
          Search all machinery
        </Link>
      </div>
    </>
  );
}
