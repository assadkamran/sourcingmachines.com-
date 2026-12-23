import Link from "next/link";
import { MarkRead } from "@/components/notifications/read";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/forms/action-form";
import { EditorTabs, TabGroup, TabPanel } from "@/components/forms/editor-tabs";
import {
  FeatureList,
  SpecificationTables,
} from "@/components/listings/product-details";
import {
  ListingFields,
  listingTabs,
  listingTabValues,
} from "@/components/listings/listing-fields";
import { ListingImages } from "@/components/listings/listing-images";
import {
  formatDate,
  linkStyles,
  PageHeading,
  Panel,
  Status,
  statusLabel,
} from "@/components/ui/panels";
import {
  addOwnImage,
  changeOwnListingStatus,
  removeOwnImage,
  updateOwnImage,
  updateOwnListing,
} from "@/features/suppliers/listing-actions";
import { getMemberships, requireUser } from "@/lib/auth/session";
import {
  formatCondition,
  formatLocation,
  formatMake,
  formatPrice,
  countryName,
} from "@/lib/utils/format-listing";
import type { Specification } from "@/lib/utils/specifications";
import { idSchema } from "@/lib/validation/admin";

export const metadata = { title: "Listing" };

const explanations = {
  draft: "Only your company and administrators can see this draft.",
  submitted:
    "An administrator will review this listing. It is locked until then. Withdraw it if you need to change something.",
  approved:
    "This listing is public. To change it, move it back to draft. That takes it off the site until it is reviewed again.",
  rejected:
    "This listing was not approved. Read the message, make your changes and send it again.",
  suspended:
    "An administrator suspended this listing, so it is hidden and cannot be changed.",
  archived: "This listing is archived and not public.",
};

// Which decisions explain the status the listing has now.
const explains: Record<string, string[]> = {
  draft: ["unpublished", "restored"],
  rejected: ["rejected"],
  suspended: ["suspended"],
  archived: ["archived"],
};

export default async function SupplierListingPage({
  params,
  searchParams,
}: PageProps<"/supplier/listings/[id]">) {
  const { supabase } = await requireUser("/supplier/listings");
  const id = idSchema.safeParse((await params).id);
  if (!id.success) notFound();
  const { tab } = await searchParams;

  const [companies, { data: listing, error }, decision] = await Promise.all([
    getMemberships(),
    supabase
      .from("listings")
      .select("*, listing_images(*)")
      .eq("id", id.data)
      .maybeSingle(),
    supabase
      .from("moderation_decisions")
      .select("decision, reason, created_at")
      .eq("listing_id", id.data)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  if (error ?? decision.error) throw error ?? decision.error;
  const company = companies.find(({ id }) => id === listing?.organization_id);
  if (!listing || !company) notFound();

  const isActive = company.status === "approved";
  const isEditable = isActive && ["draft", "rejected"].includes(listing.status);
  const message =
    decision.data &&
    explains[listing.status]?.includes(decision.data.decision) &&
    decision.data;
  const setStatus = (status: "draft" | "archived") =>
    changeOwnListingStatus.bind(null, listing.id, status);

  const photos = (
    <Panel
      title="Photos"
      intro={
        isEditable
          ? "Use your own photos of this machine. JPEG, PNG or WebP, up to 10 MB each and 12 per listing. The lowest order number is the main photo."
          : undefined
      }
    >
      <ListingImages
        supabase={supabase}
        images={listing.listing_images}
        actions={
          isEditable
            ? {
                add: addOwnImage.bind(null, listing.id),
                update: updateOwnImage.bind(null, listing.id),
                remove: removeOwnImage.bind(null, listing.id),
              }
            : undefined
        }
      />
    </Panel>
  );

  return (
    <>
      <MarkRead record={listing.id} side="supplier" />
      <PageHeading title={listing.title}>
        <span className="flex flex-wrap items-center gap-4">
          {isActive && listing.status === "approved" && (
            <Link href={`/machines/${listing.slug}`} className={linkStyles}>
              View public page
            </Link>
          )}
          <Status value={listing.status} />
        </span>
      </PageHeading>
      <div className="grid max-w-3xl gap-6">
        <p>
          <Link href="/supplier/listings" className={linkStyles}>
            Back to your listings
          </Link>
        </p>

        <Panel title="Status" intro={`Supplied by ${company.name}.`}>
          <p>
            {isActive
              ? explanations[listing.status]
              : `${company.name} is ${statusLabel(company.status)}, so its listings are hidden and cannot be changed.`}
          </p>
          {message && (
            <div className="mt-4 border-l-4 border-signal bg-drawing px-4 py-3">
              <p className="font-semibold">
                Message from the administrator, {formatDate(message.created_at)}{" "}
                UTC
              </p>
              <p className="mt-1 break-words whitespace-pre-line">
                {message.reason}
              </p>
            </div>
          )}
          {isActive && listing.status !== "suspended" && (
            <div className="mt-4 flex flex-wrap gap-4 empty:hidden">
              {listing.status === "submitted" && (
                <ActionForm
                  key="withdraw"
                  action={setStatus("draft")}
                  submitLabel="Withdraw to draft"
                  variant="outline"
                />
              )}
              {listing.status === "approved" && (
                <ActionForm
                  key="edit"
                  action={setStatus("draft")}
                  submitLabel="Move to draft to edit"
                  variant="outline"
                  confirmMessage="This takes the listing off the site until an administrator approves it again. Continue?"
                />
              )}
              {listing.status === "archived" && (
                <ActionForm
                  key="restore"
                  action={setStatus("draft")}
                  submitLabel="Restore as draft"
                  variant="outline"
                />
              )}
              {["draft", "rejected", "approved"].includes(listing.status) && (
                <ActionForm
                  key="archive"
                  action={setStatus("archived")}
                  submitLabel="Archive"
                  variant="outline"
                  confirmMessage="Archive this listing? You can restore it later as a draft."
                />
              )}
            </div>
          )}
        </Panel>

        {isEditable ? (
          <EditorTabs
            label="Listing"
            initial={typeof tab === "string" ? tab : undefined}
            tabs={[
              ...listingTabs,
              {
                value: "photos",
                label: "Photos",
                count: listing.listing_images.length,
              },
            ]}
          >
            <TabGroup values={listingTabValues}>
              <Panel title="Details">
                <ActionForm
                  action={updateOwnListing.bind(null, listing.id)}
                  submitLabel="Save draft"
                  submitAlsoLabel="Save and send for review"
                  variant="outline"
                >
                  <ListingFields
                    supabase={supabase}
                    listing={listing}
                    isSupplier
                  />
                </ActionForm>
              </Panel>
            </TabGroup>
            <TabPanel value="photos">{photos}</TabPanel>
          </EditorTabs>
        ) : (
          <>
            {photos}
            <Panel title="Details">
              <ListingSummary listing={listing} />
            </Panel>
          </>
        )}
      </div>
    </>
  );
}

function ListingSummary({
  listing,
}: {
  listing: Parameters<typeof ListingFields>[0]["listing"] & object;
}) {
  const facts = [
    { label: "Condition", value: formatCondition(listing.condition) },
    { label: "Machine", value: formatMake(listing) },
    {
      label: "Location",
      value: formatLocation({
        city: listing.city,
        province: listing.province,
        country: countryName(listing.country_code),
      }),
    },
    {
      label: "Price",
      value: formatPrice(
        listing.currency && listing.indicative_price !== null
          ? {
              visibility: "indicative",
              currency: listing.currency,
              amount: listing.indicative_price,
            }
          : { visibility: "quote_only" },
      ),
    },
    { label: "Quantity", value: listing.quantity },
    { label: "Lead time", value: listing.lead_time },
    { label: "Origin", value: listing.origin },
    { label: "Warranty", value: listing.warranty },
  ].filter(({ value }) => value);
  return (
    <>
      <p className="break-words whitespace-pre-line">{listing.description}</p>
      <dl className="mt-4 divide-y divide-line border-y border-line">
        {facts.map(({ label, value }, index) => (
          <div key={index} className="flex justify-between gap-6 py-2">
            <dt className="text-ink-soft">{label}</dt>
            <dd className="text-right break-words">{value}</dd>
          </div>
        ))}
      </dl>
      {listing.features && (
        <div className="mt-6">
          <h3 className="mb-2 font-bold">Features</h3>
          <FeatureList features={listing.features.split("\n")} />
        </div>
      )}
      <div className="mt-6">
        <SpecificationTables
          items={listing.specifications as Specification[]}
        />
      </div>
    </>
  );
}
