import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ListingResults } from "@/components/listings/listing-results";
import { Breadcrumbs } from "@/components/navigation/breadcrumbs";
import { buttonStyles } from "@/components/ui/button-styles";
import { getListingsBySupplier } from "@/features/listings/queries";
import { getSupplierBySlug } from "@/features/organizations/queries";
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
    path: `/suppliers/${supplier.slug}`,
    index: !supplier.isDemo && !isRefined(Object.keys(await searchParams)),
  });
}

export const instant = false;

const joined = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "long",
  timeZone: "UTC",
});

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
          <Breadcrumbs
            isOnMachine
            items={[
              { name: "Machinery", path: "/machines" },
              { name: supplier.name, path: `/suppliers/${supplier.slug}` },
            ]}
          />
          {supplier.isDemo && (
            <p className="mt-3 text-sm font-semibold text-signal">
              Demo supplier
            </p>
          )}
          <h1 className="mt-2 text-3xl leading-tight font-bold tracking-tight text-balance sm:text-4xl">
            {supplier.name}
          </h1>
          <p className="mt-3 text-lg text-machine-soft">
            {formatLocation(supplier.location)}
          </p>
          {supplier.approvedAt && (
            <p className="mt-1 text-machine-soft">
              Joined SourcingMachines on{" "}
              <time dateTime={supplier.approvedAt}>
                {joined.format(new Date(supplier.approvedAt))}
              </time>
            </p>
          )}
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
