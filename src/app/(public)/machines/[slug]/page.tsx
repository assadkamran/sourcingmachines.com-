import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ListingCard } from "@/components/listings/listing-card";
import { ListingPicture } from "@/components/listings/listing-picture";
import {
  FeatureList,
  SpecificationTables,
} from "@/components/listings/product-details";
import { BuyBox } from "@/components/orders/buy-box";
import { Breadcrumbs } from "@/components/navigation/breadcrumbs";
import { JsonLd } from "@/components/seo/json-ld";
import { buttonStyles } from "@/components/ui/button-styles";
import { getAllCategories } from "@/features/categories/queries";
import {
  getListingBySlug,
  getRelatedListings,
} from "@/features/listings/queries";
import { absoluteUrl, pageMetadata } from "@/lib/seo";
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
  return pageMetadata({
    title: listing.title,
    description: listing.description,
    search: { title: listing.seoTitle, description: listing.seoDescription },
    path: `/machines/${listing.slug}`,
    image: listing.images[0],
    index: !listing.isDemo,
  });
}

export const instant = false;

const schemaConditions = {
  new: "https://schema.org/NewCondition",
  used: "https://schema.org/UsedCondition",
  refurbished: "https://schema.org/RefurbishedCondition",
};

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
  const parent = categories.find(({ id }) => id === category?.parentId);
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
    // A fixed price has its own box below.
    {
      label: "Price",
      value: listing.offer ? null : formatPrice(listing.price),
    },
  ].filter(({ value }) => value !== null);

  return (
    <>
      {!listing.isDemo && (
        // No offer, price or availability: a guide price is confirmed in a quote, and a
        // fixed price can only be paid with pretend money. Add it with real payments.
        <JsonLd
          data={{
            "@type": "Product",
            name: listing.title,
            description: listing.description,
            url: absoluteUrl(`/machines/${listing.slug}`),
            image: listing.images.map(({ src }) => absoluteUrl(src)),
            category: category?.name,
            itemCondition: schemaConditions[listing.condition],
            model: listing.model ?? undefined,
            brand: listing.manufacturer
              ? { "@type": "Brand", name: listing.manufacturer }
              : undefined,
          }}
        />
      )}
      <div className="page-width pt-6">
        <Breadcrumbs
          items={[
            { name: "Machinery", path: "/machines" },
            ...[parent, category]
              .filter((item) => item !== undefined)
              .map(({ name, slug }) => ({ name, path: `/categories/${slug}` })),
            { name: listing.title, path: `/machines/${listing.slug}` },
          ]}
        />
      </div>
      <div className="page-width grid gap-10 pt-6 pb-10 lg:grid-cols-[1.1fr_0.9fr] lg:gap-14 lg:pb-14">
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
          <h1 className="text-3xl leading-tight font-bold tracking-tight text-balance sm:text-4xl">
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
          {!listing.offer && listing.price.visibility === "indicative" && (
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
            .{" "}
            <Link
              href={`/suppliers/${listing.supplierSlug}`}
              className="underline decoration-line underline-offset-2 hover:decoration-ink"
            >
              View supplier profile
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

          {listing.offer && (
            <BuyBox slug={listing.slug} offer={listing.offer} />
          )}

          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href={`/machines/${listing.slug}/request-quote`}
              className={buttonStyles(listing.offer ? "outline" : "machine")}
            >
              Request a quote
            </Link>
            <Link href="/machines" className={buttonStyles("outline")}>
              Back to search
            </Link>
          </div>
        </div>
      </div>

      {listing.features.length > 0 && (
        <section className="page-width pb-12 lg:pb-16">
          <h2 className="mb-4 text-2xl font-bold tracking-tight">Features</h2>
          <FeatureList features={listing.features} />
        </section>
      )}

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
            <div className="mt-6">
              <SpecificationTables items={listing.specifications} />
            </div>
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
