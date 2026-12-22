import { ActionForm } from "@/components/forms/action-form";
import { SelectField } from "@/components/forms/fields";
import { ListingFields } from "@/components/listings/listing-fields";
import { PageHeading, Panel } from "@/components/ui/panels";
import { createListing } from "@/features/admin/actions";
import { requireAdmin } from "@/lib/auth/admin";

export const metadata = { title: "Add listing" };

export default async function NewListingPage() {
  const { supabase } = await requireAdmin();
  const { data: suppliers, error } = await supabase
    .from("organizations")
    .select("id, name, status")
    .order("name");
  if (error) throw error;

  return (
    <>
      <PageHeading title="Add listing" />
      <Panel
        title="Listing details"
        intro="The listing is saved as a draft that belongs to the supplier you choose. You can add images and publish it on the next page."
      >
        <ActionForm action={createListing} submitLabel="Save draft">
          <SelectField
            name="organization_id"
            label="Supplier that owns this listing"
            required
            defaultValue=""
          >
            <option value="">Choose</option>
            {suppliers.map(({ id, name, status }) => (
              <option key={id} value={id}>
                {status === "approved" ? name : `${name} (${status})`}
              </option>
            ))}
          </SelectField>
          <ListingFields supabase={supabase} />
        </ActionForm>
      </Panel>
    </>
  );
}
