import Form from "next/form";
import { buttonStyles } from "@/components/ui/button-styles";
import { getAllCategories } from "@/features/categories/queries";
import { getListingFilterOptions } from "@/features/listings/queries";
import type { ListingCondition, ListingPrice } from "@/features/listings/types";
import { MAX_QUERY_LENGTH } from "@/lib/validation/machine-search";

type MachineSearchProps = {
  query?: string;
  categorySlug?: string;
  condition?: ListingCondition | "";
  manufacturer?: string;
  location?: string;
  price?: ListingPrice["visibility"] | "";
  action?: string;
  showFilters?: boolean;
  lockCategory?: boolean;
};

const fieldStyles =
  "h-13 w-full rounded-sm border border-ink-soft/60 bg-white px-3.5 text-base text-ink placeholder:text-ink-soft";

export async function MachineSearch({
  query = "",
  categorySlug = "",
  condition = "",
  manufacturer = "",
  location = "",
  price = "",
  action = "/machines",
  showFilters = false,
  lockCategory = false,
}: MachineSearchProps) {
  const [categories, filterOptions] = await Promise.all([
    getAllCategories(),
    showFilters ? getListingFilterOptions() : Promise.resolve(null),
  ]);

  // Main categories, plus the current one when it is a subcategory.
  const options = categories.filter(
    ({ slug, parentId }) => !parentId || slug === categorySlug,
  );

  return (
    <Form
      action={action}
      role="search"
      aria-label="Machine search"
      // Remount when the URL changes so the fields show the current search.
      key={`${query}|${categorySlug}|${condition}|${manufacturer}|${location}|${price}`}
      className="grid gap-4"
    >
      <div
        className={
          lockCategory
            ? "grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end"
            : "grid gap-4 sm:grid-cols-[1.4fr_1fr] lg:grid-cols-[1.4fr_1fr_auto] lg:items-end"
        }
      >
        <label className="block">
          <span className="mb-1.5 block font-semibold">
            What machine do you need?
          </span>
          <input
            type="search"
            name="q"
            defaultValue={query}
            maxLength={MAX_QUERY_LENGTH}
            placeholder="Machine, maker or city"
            className={fieldStyles}
          />
        </label>
        {lockCategory ? (
          <input type="hidden" name="category" value={categorySlug} />
        ) : (
          <label className="block">
            <span className="mb-1.5 block font-semibold">Category</span>
            <select
              name="category"
              defaultValue={categorySlug}
              className={`select-arrow ${fieldStyles}`}
            >
              <option value="">All categories</option>
              {options.map(({ slug, name }) => (
                <option key={slug} value={slug}>
                  {name}
                </option>
              ))}
            </select>
          </label>
        )}
        {!showFilters && (
          <button
            type="submit"
            className={buttonStyles(
              "signal",
              lockCategory ? "h-13" : "h-13 sm:col-span-2 lg:col-span-1",
            )}
          >
            Search machinery
          </button>
        )}
      </div>

      {showFilters && filterOptions && (
        <fieldset className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <legend className="sr-only">Filters</legend>
          <label className="block">
            <span className="mb-1.5 block font-semibold">Condition</span>
            <select
              name="condition"
              defaultValue={condition}
              className={`select-arrow ${fieldStyles}`}
            >
              <option value="">Any condition</option>
              <option value="new">New</option>
              <option value="used">Used</option>
              <option value="refurbished">Refurbished</option>
            </select>
          </label>
          <label className="block">
            <span className="mb-1.5 block font-semibold">Manufacturer</span>
            <select
              name="manufacturer"
              defaultValue={manufacturer}
              className={`select-arrow ${fieldStyles}`}
            >
              <option value="">Any manufacturer</option>
              {filterOptions.manufacturers.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1.5 block font-semibold">Location</span>
            <select
              name="location"
              defaultValue={location}
              className={`select-arrow ${fieldStyles}`}
            >
              <option value="">Any province or region</option>
              {filterOptions.locations.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1.5 block font-semibold">Price</span>
            <select
              name="price"
              defaultValue={price}
              className={`select-arrow ${fieldStyles}`}
            >
              <option value="">Any price</option>
              <option value="quote_only">Price on request</option>
              <option value="indicative">Indicative price</option>
            </select>
          </label>
          <div className="sm:col-span-2 xl:col-span-4">
            <button type="submit" className={buttonStyles("signal", "h-13")}>
              Search machinery
            </button>
          </div>
        </fieldset>
      )}
    </Form>
  );
}

// Holds the form's space while its options load.
export function MachineSearchSkeleton({
  showFilters = false,
}: {
  showFilters?: boolean;
}) {
  return (
    <div className={showFilters ? "min-h-64" : "min-h-22"}>
      <p role="status">Loading search</p>
    </div>
  );
}
