import Link from "next/link";
import { EditorTabs, TabPanel } from "@/components/forms/editor-tabs";
import {
  FeatureList,
  SpecificationTables,
} from "@/components/listings/product-details";
import { buttonStyles } from "@/components/ui/button-styles";
import type { Listing } from "@/features/listings/types";
import type { Supplier } from "@/features/organizations/types";
import {
  countryName,
  formatLocation,
  formatMoney,
} from "@/lib/utils/format-listing";

function Facts({ rows }: { rows: [string, string | null | undefined][] }) {
  return (
    <dl className="max-w-3xl divide-y divide-line border-y border-line">
      {rows
        .filter(([, value]) => value)
        .map(([label, value]) => (
          <div key={label} className="grid gap-1 py-3 sm:grid-cols-[12rem_1fr]">
            <dt className="text-ink-soft">{label}</dt>
            <dd className="min-w-0 break-words whitespace-pre-line">{value}</dd>
          </div>
        ))}
    </dl>
  );
}

const note = "mb-5 max-w-[56ch] text-ink-soft";

// A tab appears only when there is something in it. All text is in the page from the
// start, so search engines read every tab.
export function ProductTabs({
  listing,
  supplier,
  initial,
}: {
  listing: Listing;
  supplier: Supplier | undefined;
  initial: string;
}) {
  const { offer } = listing;
  const tabs = [
    {
      value: "features",
      label: "Features",
      content: listing.features.length > 0 && (
        <FeatureList features={listing.features} />
      ),
    },
    {
      value: "specifications",
      label: "Specifications",
      content: listing.specifications.length > 0 && (
        <>
          <p className={note}>
            {listing.isDemo
              ? "These figures are part of the fictional demo listing. A real listing would show only what the supplier provided."
              : "Provided by the supplier. Confirm the details that matter to you before ordering."}
          </p>
          <SpecificationTables items={listing.specifications} />
        </>
      ),
    },
    {
      value: "shipping",
      label: "Shipping",
      content: (
        <>
          {!offer && (
            <p className={note}>
              The supplier gives the shipping cost and delivery terms in a
              quote. Say where the machine should go when you ask for one.
            </p>
          )}
          <Facts
            rows={[
              ["Machine location", formatLocation(listing.location)],
              ["Lead time", offer ? null : listing.leadTime],
              [
                "Shipping",
                offer &&
                  (offer.shipping
                    ? `${formatMoney(offer.shipping, offer.currency)} for each machine`
                    : "Free"),
              ],
              ["Delivery time", offer?.deliveryTime],
              ["Sent to", offer?.countries.map(countryName).join(", ")],
              ["Taxes and duties", offer?.taxNote],
              ["Returns", offer?.returnsPolicy],
            ]}
          />
        </>
      ),
    },
    {
      value: "supplier",
      label: "Supplier information",
      content: supplier && (
        <>
          <Facts
            rows={[
              ["Company", supplier.name],
              ["Location", formatLocation(supplier.location)],
              ["About", supplier.summary],
            ]}
          />
          <Link
            href={`/suppliers/${supplier.slug}`}
            className={buttonStyles("outline", "mt-5")}
          >
            View supplier profile
          </Link>
        </>
      ),
    },
    {
      value: "warranty",
      label: "Warranty",
      content: listing.warranty && (
        <p className="max-w-[70ch] leading-relaxed break-words whitespace-pre-line">
          {listing.warranty}
        </p>
      ),
    },
  ].filter(({ content }) => content);

  return (
    <EditorTabs
      label="Product details"
      tabs={tabs.map(({ value, label }) => ({ value, label }))}
      initial={initial}
      isWide
    >
      {tabs.map(({ value, label, content }) => (
        <TabPanel key={value} value={value}>
          <h2 className="sr-only">{label}</h2>
          {content}
        </TabPanel>
      ))}
    </EditorTabs>
  );
}
