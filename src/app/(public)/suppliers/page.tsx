import type { Metadata } from "next";
import Link from "next/link";
import { Pagination } from "@/components/listings/pagination";
import { Breadcrumbs } from "@/components/navigation/breadcrumbs";
import { getSuppliers } from "@/features/organizations/queries";
import { isRefined, pageMetadata } from "@/lib/seo";
import { formatLocation } from "@/lib/utils/format-listing";
import { pageNumber } from "@/lib/validation/machine-search";

const intro =
  "Companies that offer machinery on SourcingMachines, in alphabetical order. Open one to see its machines and ask for a quote.";

export async function generateMetadata({
  searchParams,
}: PageProps<"/suppliers">): Promise<Metadata> {
  const [params, { hasReal }] = await Promise.all([
    searchParams,
    getSuppliers(),
  ]);
  return pageMetadata({
    title: "Machinery suppliers",
    description: intro,
    path: "/suppliers",
    // Fictional companies alone are nothing to find.
    index: hasReal && !isRefined(Object.keys(params)),
  });
}

export const instant = false;

export default async function SuppliersPage({
  searchParams,
}: PageProps<"/suppliers">) {
  const { suppliers, page, pageCount } = await getSuppliers(
    pageNumber.parse((await searchParams).page),
  );
  return (
    <div className="page-width py-8 lg:py-12">
      <Breadcrumbs items={[{ name: "Suppliers", path: "/suppliers" }]} />
      <h1 className="mt-4 text-3xl font-bold tracking-tight sm:text-4xl">
        Machinery suppliers
      </h1>
      <p className="mt-3 max-w-[60ch] text-lg text-ink-soft">{intro}</p>
      {suppliers.some(({ isDemo }) => isDemo) && (
        <p className="mt-2 text-ink-soft">
          Suppliers marked as demo are fictional.
        </p>
      )}
      {suppliers.length === 0 ? (
        <p className="mt-10">No suppliers have been approved yet.</p>
      ) : (
        <ul className="mt-10 grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
          {suppliers.map((supplier) => (
            <li
              key={supplier.slug}
              className="flex min-w-0 flex-col rounded-plate border border-line bg-white p-5"
            >
              <h2 className="text-xl leading-snug font-bold break-words">
                <Link
                  href={`/suppliers/${supplier.slug}`}
                  className="hover:underline"
                >
                  {supplier.name}
                </Link>
              </h2>
              <p className="mt-1 text-ink-soft">
                {formatLocation(supplier.location)}
              </p>
              {supplier.summary && (
                <p className="mt-3 line-clamp-3 leading-relaxed break-words">
                  {supplier.summary}
                </p>
              )}
              <p className="mt-auto flex flex-wrap items-center gap-3 pt-4">
                <span className="font-medium">
                  {supplier.machines === 0
                    ? "No machines listed yet"
                    : `${supplier.machines} ${supplier.machines === 1 ? "machine" : "machines"}`}
                </span>
                {supplier.isDemo && (
                  <span className="rounded-sm bg-shop px-2 py-1 text-sm font-semibold">
                    Demo supplier
                  </span>
                )}
              </p>
            </li>
          ))}
        </ul>
      )}
      <Pagination page={page} pageCount={pageCount} path="/suppliers" />
    </div>
  );
}
