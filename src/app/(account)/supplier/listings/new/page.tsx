import Link from "next/link";
import { redirect } from "next/navigation";
import { ActionForm } from "@/components/forms/action-form";
import { SelectField } from "@/components/forms/fields";
import { EditorTabs } from "@/components/forms/editor-tabs";
import {
  ListingFields,
  listingTabs,
} from "@/components/listings/listing-fields";
import { linkStyles, PageHeading, Panel } from "@/components/ui/panels";
import { createOwnListing } from "@/features/suppliers/listing-actions";
import { getMemberships, requireUser } from "@/lib/auth/session";

export const metadata = { title: "Add listing" };

export default async function NewSupplierListingPage({
  searchParams,
}: PageProps<"/supplier/listings/new">) {
  const { supabase } = await requireUser("/supplier/listings/new");
  const companies = (await getMemberships()).filter(
    ({ status }) => status === "approved",
  );
  if (companies.length === 0) redirect("/supplier/dashboard");
  const { company } = await searchParams;
  const selected = companies.find(({ id }) => id === company) ?? companies[0]!;

  return (
    <>
      <PageHeading title="Add listing" />
      <div className="grid max-w-3xl gap-6">
        <p>
          <Link href="/supplier/listings" className={linkStyles}>
            Back to your listings
          </Link>
        </p>
        <Panel
          title="Listing details"
          intro="Give only facts you can support. After saving the draft you can add photos and send it for review."
        >
          <ActionForm action={createOwnListing} submitLabel="Save draft">
            {companies.length > 1 ? (
              <SelectField
                name="organization_id"
                label="Company that supplies this machine"
                required
                defaultValue={selected.id}
              >
                {companies.map(({ id, name }) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </SelectField>
            ) : (
              <>
                <input
                  type="hidden"
                  name="organization_id"
                  value={selected.id}
                />
                <p>Company: {selected.name}</p>
              </>
            )}
            <EditorTabs label="Listing" tabs={[...listingTabs]}>
              <ListingFields
                supabase={supabase}
                isSupplier
                defaultCountry={selected.country_code}
              />
            </EditorTabs>
          </ActionForm>
        </Panel>
      </div>
    </>
  );
}
