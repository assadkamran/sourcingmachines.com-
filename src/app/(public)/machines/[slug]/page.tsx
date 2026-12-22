import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ListingCard } from "@/components/listings/listing-card";
import { ListingPicture } from "@/components/listings/listing-picture";
import { buttonStyles } from "@/components/ui/button-styles";
import { getAllCategories } from "@/features/categories/queries";
import {
  getListingBySlug,
  getRelatedListings,
} from "@/features/listings/queries";
import {
  formatCondition,
  formatLocation,
  formatMake,
  formatPrice,
} from "@/lib/utils/format-listing";

export async function generateMetadata({
  params,
}: PageProps<"/machines/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const listing = await getListingBySlug(slug);
  if (!listing) notFound();
  return {
    title: listing.title,
    description: listing.description.slice(0, 160),
  };
}

export const instant = false;

export default async function ListingPage({
  params,
}: PageProps<"/machines/[slug]">) {
  const { slug } = await params;
  const listing = await getListingBySlug(slug);
  if (!listing) notFound();

  const [categories, related] = await Promise.all([
    getAllCategories(),
    getRelatedListings(listing),
  ]);
  const category = categories.find(({ id }) => id === listing.categoryId);
  const [mainImage, ...otherImages] = listing.images;

  const facts = [
    { label: "Condition", value: formatCondition(listing.condition) },
    { label: "Location", value: formatLocation(listing.location) },
    { label: "Manufacturer", value: listing.manufacturer },
    { label: "Model", value: listing.model },
    { label: "Year", value: listing.year },
    { label: "Origin", value: listing.origin },
    { label: "Quantity available", value: listing.quantity },
    { label: "Lead time", value: listing.leadTime },
    { label: "Price", value: formatPrice(listing.price) },
  ].filter(({ value }) => value !== null);

  return (
    <>
      <div className="page-width grid gap-10 py-10 lg:grid-cols-[1.1fr_0.9fr] lg:gap-14 lg:py-14">
        <div>
          <div className="relative aspect-[4/3] overflow-hidden rounded-plate bg-drawing">
            <ListingPicture
              image={mainImage}
              sizes="(width >= 64rem) 50vw, 100vw"
              preload
            />
            {listing.isDemo && (
              <p className="absolute top-3 left-3 rounded-sm bg-white px-2 py-1 text-sm font-semibold text-ink">
                Demo listing
              </p>
            )}
          </div>
          {otherImages.length > 0 && (
            <ul className="mt-4 grid grid-cols-2 gap-4">
              {otherImages.map((image) => (
                <li
                  key={image.src}
                  className="relative aspect-[4/3] overflow-hidden rounded-plate bg-drawing"
                >
                  <ListingPicture
                    image={image}
                    sizes="(width >= 64rem) 25vw, 50vw"
                  />
                </li>
              ))}
            </ul>
          )}
        </div>

        <div>
          {category && (
            <p className="text-ink-soft">
              <Link
                href={`/categories/${category.slug}`}
                className="underline decoration-line underline-offset-2 hover:decoration-ink"
              >
                {category.name}
              </Link>
            </p>
          )}
          <h1 className="mt-2 text-3xl leading-tight font-bold tracking-tight text-balance sm:text-4xl">
            {listing.title}
          </h1>
          <p className="mt-3 text-lg text-ink-soft">{formatMake(listing)}</p>
          <p className="mt-5 max-w-[56ch] leading-relaxed break-words whitespace-pre-line">
            {listing.description}
          </p>

          <dl className="mt-8 divide-y divide-line border-y border-line">
            {facts.map(({ label, value }) => (
              <div key={label} className="flex justify-between gap-4 py-3">
                <dt className="text-ink-soft">{label}</dt>
                <dd className="text-right font-medium">{value}</dd>
              </div>
            ))}
          </dl>
          {listing.price.visibility === "indicative" && (
            <p className="mt-2 text-sm text-ink-soft">
              Indicative price. The supplier confirms the amount in a quote.
            </p>
          )}

          <p className="mt-6">
            Supplier:{" "}
            <Link
              href={`/suppliers/${listing.supplierSlug}`}
              className="font-semibold underline decoration-line underline-offset-2 hover:decoration-ink"
            >
              {listing.supplierName}
            </Link>
          </p>
          {listing.warranty && (
            <p className="mt-3 max-w-[56ch] break-words whitespace-pre-line">
              <strong className="font-semibold">Warranty:</strong>{" "}
              {listing.warranty}
            </p>
          )}
          {listing.videoUrl && (
            <p className="mt-3">
              <a
                href={listing.videoUrl}
                rel="nofollow noopener noreferrer"
                className="font-semibold underline decoration-line underline-offset-2 hover:decoration-ink"
              >
                Watch the supplier&apos;s video
              </a>
            </p>
          )}

          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href={`/machines/${listing.slug}/request-quote`}
              className={buttonStyles("machine")}
            >
              Request a quote
            </Link>
            <Link href="/machines" className={buttonStyles("outline")}>
              Back to search
            </Link>
          </div>
        </div>
      </div>

      {listing.specifications.length > 0 && (
        <section className="bg-shop">
          <div className="page-width py-12 lg:py-16">
            <h2 className="text-2xl font-bold tracking-tight">
              Specifications
            </h2>
            <p className="mt-2 max-w-[56ch] text-ink-soft">
              {listing.isDemo
                ? "These figures are part of the fictional demo listing. A real listing would show only what the supplier provided."
                : "Provided by the supplier. Confirm the details that matter to you before ordering."}
            </p>
            <dl className="mt-6 divide-y divide-line border-y border-line bg-white">
              {listing.specifications.map(({ label, value }) => (
                <div
                  key={label}
                  className="flex justify-between gap-4 px-5 py-3 sm:px-6"
                >
                  <dt className="text-ink-soft">{label}</dt>
                  <dd className="text-right font-medium">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>
      )}

      {related.length > 0 && (
        <section className="page-width py-12 lg:py-16">
          <h2 className="text-2xl font-bold tracking-tight">
            Similar machinery
          </h2>
          <ul className="mt-6 grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
            {related.map((item) => (
              <li key={item.slug}>
                <ListingCard listing={item} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
