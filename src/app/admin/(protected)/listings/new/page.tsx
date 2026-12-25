import { ActionForm } from "@/components/forms/action-form";
import { SelectField } from "@/components/forms/fields";
import { EditorTabs } from "@/components/forms/editor-tabs";
import {
  ListingFields,
  listingTabs,
} from "@/components/listings/listing-fields";
import { PageHeading, Panel } from "@/components/ui/panels";
import { createListing } from "@/features/admin/actions";
import { requireAdmin } from "@/lib/auth/admin";

export const metadata = { title: "Add listing" };

export default async function NewListingPage({
  searchParams,
}: PageProps<"/admin/listings/new">) {
  const { supabase } = await requireAdmin();
  const { data: suppliers, error } = await supabase
    .from("organizations")
    .select("id, name, status, country_code")
    .order("name");
  if (error) throw error;
  // Set when coming from a supplier's page.
  const wanted = (await searchParams).supplier;
  const chosen = suppliers.find(({ id }) => id === wanted);

  return (
    <div className="max-w-3xl">
      <PageHeading
        title="Add listing"
        parent={{ href: "/admin/listings", label: "Listings" }}
      />
      <Panel
        title="Listing details"
        intro="The listing is saved as a draft that belongs to the supplier you choose. You can add images and publish it on the next page."
      >
        <ActionForm action={createListing} submitLabel="Save draft">
          <SelectField
            name="organization_id"
            label="Supplier that owns this listing"
            required
            defaultValue={chosen?.id ?? ""}
          >
            <option value="">Choose</option>
            {suppliers.map(({ id, name, status }) => (
              <option key={id} value={id}>
                {status === "approved" ? name : `${name} (${status})`}
              </option>
            ))}
          </SelectField>
          <EditorTabs label="Listing" tabs={[...listingTabs]}>
            <ListingFields
              supabase={supabase}
              defaultCountry={chosen?.country_code}
            />
          </EditorTabs>
        </ActionForm>
      </Panel>
    </div>
  );
}
