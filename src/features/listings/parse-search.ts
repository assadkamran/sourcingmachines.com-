import { machineSearchSchema } from "@/lib/validation/machine-search";
import { getListingFilterOptions } from "./queries";
import type { ListingSearch } from "./types";

export async function parseMachineSearch(
  searchParams: Record<string, string | string[] | undefined>,
): Promise<ListingSearch & { query: string; page: number }> {
  const parsed = machineSearchSchema.parse(searchParams);
  const options = await getListingFilterOptions();

  return {
    query: parsed.q,
    categorySlug: parsed.category,
    condition: parsed.condition,
    manufacturer: options.manufacturers.includes(parsed.manufacturer ?? "")
      ? parsed.manufacturer
      : undefined,
    location: options.locations.includes(parsed.location ?? "")
      ? parsed.location
      : undefined,
    price: parsed.price,
    page: parsed.page,
  };
}
