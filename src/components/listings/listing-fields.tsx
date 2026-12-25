import type { SupabaseClient } from "@supabase/supabase-js";
import { SeoFields } from "@/components/admin/seo-fields";
import { TabPanel } from "@/components/forms/editor-tabs";
import { SpecificationEditor } from "@/components/listings/specification-editor";
import type { Specification } from "@/lib/utils/specifications";
import { countries } from "@/lib/utils/countries";
import type { Database } from "@/types/database";
import {
  SelectField,
  TextAreaField,
  TextField,
} from "@/components/forms/fields";

type Listing = Database["public"]["Tables"]["listings"]["Row"];

// The tabs this form fills. Use it inside EditorTabs.
export const listingTabs = [
  { value: "general", label: "General" },
  { value: "features", label: "Features" },
  { value: "specifications", label: "Specifications" },
  { value: "price", label: "Price & location" },
  { value: "links", label: "Links & search" },
] as const;
type ListingTab = (typeof listingTabs)[number]["value"];
export const listingTabValues = listingTabs.map(({ value }) => value);

export async function ListingFields({
  supabase,
  listing,
  isSupplier = false,
  defaultCountry = "",
}: {
  supabase: SupabaseClient<Database>;
  listing?: Listing;
  isSupplier?: boolean;
  // For a new listing: the country of the company, which can be changed.
  defaultCountry?: string;
}) {
  const { data: categories, error } = await supabase
    .from("categories")
    .select("id, name, parent_id, is_active")
    .order("sort_order");
  if (error) throw error;
  // A supplier does not see switched-off categories, so theirs may be missing.
  const isCategoryGone =
    listing && !categories.some(({ id }) => id === listing.category_id);
  const label = (item: { name: string; is_active: boolean }) =>
    item.is_active ? item.name : `${item.name} (inactive)`;
  return (
    <>
      <Tab value="general">
        <TextField
          name="title"
          label="Title"
          required
          minLength={3}
          maxLength={160}
          defaultValue={listing?.title}
          className="sm:col-span-2"
        />
        <SelectField
          name="category_id"
          label="Category"
          required
          defaultValue={isCategoryGone ? "" : (listing?.category_id ?? "")}
          hint={
            isCategoryGone
              ? "The earlier category is no longer used. Choose another."
              : "Choose the most specific one that fits"
          }
        >
          <option value="">Choose</option>
          {categories
            .filter(({ parent_id }) => !parent_id)
            .map((parent) => (
              <optgroup key={parent.id} label={label(parent)}>
                <option value={parent.id}>{label(parent)}</option>
                {categories
                  .filter(({ parent_id }) => parent_id === parent.id)
                  .map((child) => (
                    <option key={child.id} value={child.id}>
                      {parent.name}: {label(child)}
                    </option>
                  ))}
              </optgroup>
            ))}
        </SelectField>
        <SelectField
          name="condition"
          label="Condition"
          required
          defaultValue={listing?.condition ?? ""}
        >
          <option value="">Choose</option>
          <option value="new">New</option>
          <option value="used">Used</option>
          <option value="refurbished">Refurbished</option>
        </SelectField>
        <TextAreaField
          name="description"
          label="Description"
          required
          rows={5}
          maxLength={4000}
          defaultValue={listing?.description}
          className="sm:col-span-2"
        />
        <TextField
          name="manufacturer"
          label="Manufacturer"
          maxLength={120}
          defaultValue={listing?.manufacturer ?? ""}
        />
        <TextField
          name="model"
          label="Model"
          maxLength={120}
          defaultValue={listing?.model ?? ""}
        />
        <TextField
          name="year"
          label="Year"
          inputMode="numeric"
          maxLength={4}
          defaultValue={listing?.year ?? ""}
        />
        <TextField
          name="quantity"
          label="Quantity available"
          inputMode="numeric"
          maxLength={7}
          defaultValue={listing?.quantity ?? ""}
        />
      </Tab>
      <Tab value="features">
        <TextAreaField
          name="features"
          label="Features"
          rows={14}
          maxLength={10000}
          defaultValue={listing?.features}
          hint="One per line. Whole sentences are fine, and bullets are added for you."
          className="sm:col-span-2"
        />
      </Tab>
      <TabPanel value="specifications">
        <SpecificationEditor
          name="specifications"
          defaultValue={(listing?.specifications ?? []) as Specification[]}
        />
      </TabPanel>
      <TabPanel value="price">
        <div className="grid gap-8">
          <Group title="Price and delivery">
            <SelectField
              name="price_visibility"
              label="Price"
              defaultValue={listing?.price_visibility ?? "quote_only"}
              hint="Price on request clears the amount"
            >
              <option value="quote_only">Price on request</option>
              <option value="indicative">Indicative price</option>
            </SelectField>
            <div className="grid grid-cols-[1fr_6rem] gap-3">
              <TextField
                name="indicative_price"
                label="Amount"
                inputMode="decimal"
                maxLength={15}
                defaultValue={listing?.indicative_price ?? ""}
              />
              <TextField
                name="currency"
                label="Currency"
                maxLength={3}
                defaultValue={listing?.currency ?? "USD"}
              />
            </div>
            <TextField
              name="lead_time"
              label="Lead time"
              maxLength={200}
              defaultValue={listing?.lead_time ?? ""}
            />
            <TextAreaField
              name="warranty"
              label="Warranty"
              maxLength={1000}
              defaultValue={listing?.warranty ?? ""}
              className="sm:col-span-2"
            />
          </Group>
          <Group title="Location">
            <TextField
              name="city"
              label="City"
              maxLength={80}
              defaultValue={listing?.city ?? ""}
            />
            <TextField
              name="province"
              label="Province or region"
              maxLength={80}
              defaultValue={listing?.province ?? ""}
            />
            <SelectField
              name="country_code"
              label="Country"
              required
              defaultValue={listing?.country_code ?? defaultCountry}
            >
              <option value="">Choose the country</option>
              {countries.map(({ code, name }) => (
                <option key={code} value={code}>
                  {name}
                </option>
              ))}
            </SelectField>
            <TextField
              name="origin"
              label="Origin"
              maxLength={120}
              defaultValue={listing?.origin ?? ""}
              hint={
                isSupplier
                  ? "Where it was made, if you know"
                  : "Only if the supplier has stated it"
              }
            />
          </Group>
        </div>
      </TabPanel>
      <Tab value="links">
        <TextField
          name="video_url"
          label="Video link"
          type="url"
          maxLength={500}
          defaultValue={listing?.video_url ?? ""}
        />
        <TextField
          name="search_terms"
          label="Extra search words"
          maxLength={500}
          defaultValue={listing?.search_terms}
        />
        {!isSupplier && (
          <TextField
            name="slug"
            label="Web address"
            required={Boolean(listing)}
            maxLength={80}
            defaultValue={listing?.slug}
            hint={
              listing
                ? "Old addresses of published listings keep working"
                : "Leave empty to create it from the title"
            }
          />
        )}
        {!isSupplier && (
          <div className="sm:col-span-2">
            <SeoFields
              title={listing?.title ?? ""}
              description={listing?.description ?? ""}
              path={`/machines/${listing?.slug ?? "…"}`}
              defaultTitle={listing?.seo_title}
              defaultDescription={listing?.seo_description}
            />
          </div>
        )}
      </Tab>
    </>
  );
}

function Tab({
  value,
  children,
}: {
  value: ListingTab;
  children: React.ReactNode;
}) {
  return (
    <TabPanel value={value}>
      <div className="grid gap-4 sm:grid-cols-2">{children}</div>
    </TabPanel>
  );
}

function Group({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-3 text-lg font-bold">{title}</legend>
      <div className="grid gap-4 sm:grid-cols-2">{children}</div>
    </fieldset>
  );
}
