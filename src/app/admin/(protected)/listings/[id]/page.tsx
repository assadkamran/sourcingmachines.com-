import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/forms/action-form";
import { AuditHistory, getEmails } from "@/components/admin/audit-list";
import { ListingFields } from "@/components/listings/listing-fields";
import { ListingImages } from "@/components/listings/listing-images";
import { ReasonForm } from "@/components/admin/reason-form";
import { linkStyles, PageHeading, Panel, Status } from "@/components/ui/panels";
import {
  addListingImage,
  removeListingImage,
  setListingOwner,
  setListingStatus,
  updateListing,
  updateListingImage,
} from "@/features/admin/actions";
import { requireAdmin } from "@/lib/auth/admin";
import { idSchema } from "@/lib/validation/admin";
import type { Database } from "@/types/database";

export const metadata = { title: "Listing" };

const publish = { value: "publish", label: "Publish" };
const archive = { value: "archive", label: "Archive" };

// What the database allows from each status.
const choices: Record<
  Database["public"]["Enums"]["listing_status"],
  { value: string; label: string }[]
> = {
  draft: [publish, archive],
  submitted: [
    { value: "publish", label: "Approve and publish" },
    { value: "reject", label: "Reject" },
    archive,
  ],
  rejected: [publish, archive],
  approved: [
    { value: "unpublish", label: "Unpublish (back to draft)" },
    { value: "suspend", label: "Suspend (supplier cannot edit)" },
    archive,
  ],
  suspended: [{ value: "reactivate", label: "Reactivate and publish" }],
  archived: [{ value: "restore", label: "Restore as draft" }],
};

export default async function AdminListingPage({
  params,
}: PageProps<"/admin/listings/[id]">) {
  const { supabase } = await requireAdmin();
  const id = idSchema.safeParse((await params).id);
  if (!id.success) notFound();

  const [listingResult, suppliersResult] = await Promise.all([
    supabase
      .from("listings")
      .select(
        "*, organizations(id, name, status), listing_images(*), listing_authorship(*)",
      )
      .eq("id", id.data)
      .maybeSingle(),
    supabase.from("organizations").select("id, name, status").order("name"),
  ]);
  if (listingResult.error) throw listingResult.error;
  if (suppliersResult.error) throw suppliersResult.error;
  const listing = listingResult.data;
  if (!listing) notFound();

  const owner = listing.organizations;
  const authorship = listing.listing_authorship;
  const emails = await getEmails(supabase, [
    authorship?.created_by,
    authorship?.updated_by,
  ]);

  return (
    <>
      <PageHeading
        title={listing.title}
        parent={{ href: "/admin/listings", label: "Listings" }}
      >
        <span className="flex flex-wrap items-center gap-4">
          {listing.status === "approved" && owner.status === "approved" && (
            <Link href={`/machines/${listing.slug}`} className={linkStyles}>
              View public page
            </Link>
          )}
          <Status value={listing.status} />
        </span>
      </PageHeading>
      <div className="grid items-start gap-6 xl:grid-cols-[1.6fr_1fr]">
        <div className="grid gap-6">
          <Panel title="Details">
            <ActionForm
              action={updateListing.bind(null, listing.id)}
              submitLabel="Save details"
            >
              <ListingFields supabase={supabase} listing={listing} />
            </ActionForm>
          </Panel>

          <Panel
            title="Photos"
            intro="JPEG, PNG or WebP, up to 10 MB each and 12 per listing. The lowest order number is the main photo."
          >
            <ListingImages
              supabase={supabase}
              images={listing.listing_images}
              actions={{
                add: addListingImage.bind(null, listing.id),
                update: updateListingImage,
                remove: removeListingImage,
              }}
            />
          </Panel>
        </div>

        <div className="grid gap-6">
          <Panel title="Status">
            {owner.status !== "approved" && (
              <p className="mb-4">
                The supplier is {owner.status}, so this listing is not public
                whatever its status.
              </p>
            )}
            <ReasonForm
              key={listing.status}
              action={setListingStatus.bind(
                null,
                listing.id,
                listing.updated_at,
              )}
              choiceLabel="Action"
              choices={choices[listing.status]}
              submitLabel="Change status"
              reasonHint="Recorded in the audit log and shown to the supplier"
            />
          </Panel>
          <Panel title="Ownership">
            <dl className="mb-5 grid gap-2 break-words">
              <div>
                <dt className="font-semibold">Supplier (owner)</dt>
                <dd>
                  <Link
                    href={`/admin/suppliers/${owner.id}`}
                    className={linkStyles}
                  >
                    {owner.name}
                  </Link>
                </dd>
              </div>
              <div>
                <dt className="font-semibold">Created by</dt>
                <dd>
                  {emails.get(authorship?.created_by ?? "") ?? "Not recorded"}
                </dd>
              </div>
              <div>
                <dt className="font-semibold">Last edited by</dt>
                <dd>
                  {emails.get(authorship?.updated_by ?? "") ?? "Not recorded"}
                </dd>
              </div>
            </dl>
            <ReasonForm
              key={owner.id}
              action={setListingOwner.bind(null, listing.id)}
              choiceLabel="Move to supplier"
              choices={suppliersResult.data
                .filter((supplier) => supplier.id !== owner.id)
                .map(({ id: value, name, status }) => ({
                  value,
                  label: status === "approved" ? name : `${name} (${status})`,
                }))}
              submitLabel="Change owner"
              reasonHint="Existing quote requests stay with the current supplier"
              confirmMessage="Move this listing to another supplier?"
            />
          </Panel>
          <Panel title="History">
            <AuditHistory
              supabase={supabase}
              entityType="listing"
              entityId={listing.id}
            />
          </Panel>
        </div>
      </div>
    </>
  );
}
