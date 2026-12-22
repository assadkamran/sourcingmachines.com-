import { z } from "zod";
import type { ListingSearch } from "@/features/listings/types";

export const MAX_QUERY_LENGTH = 100;

const firstValue = (value: unknown) =>
  Array.isArray(value) ? value[0] : value;

const optionalText = z.preprocess(
  firstValue,
  z.string().trim().max(80).optional().catch(undefined),
);

export const pageNumber = z.preprocess(
  firstValue,
  z.coerce.number().int().min(1).max(10000).catch(1),
);

// Search parameters come from the URL, so anyone can edit them. Values that
// fail validation fall back to "not set" and never break the page.
export const machineSearchSchema = z.object({
  q: z.preprocess(
    firstValue,
    z
      .string()
      .transform((value) => value.trim().slice(0, MAX_QUERY_LENGTH))
      .catch(""),
  ),
  category: z.preprocess(
    firstValue,
    z
      .string()
      .regex(/^[a-z0-9-]{1,80}$/)
      .optional()
      .catch(undefined),
  ),
  condition: z.preprocess(
    firstValue,
    z.enum(["new", "used", "refurbished"]).optional().catch(undefined),
  ),
  manufacturer: optionalText,
  location: optionalText,
  price: z.preprocess(
    firstValue,
    z.enum(["quote_only", "indicative"]).optional().catch(undefined),
  ),
  page: pageNumber,
});

// The same search as address parameters, for page links.
export function toSearchParams(
  search: ListingSearch,
): Record<string, string | undefined> {
  return {
    q: search.query,
    category: search.categorySlug,
    condition: search.condition,
    manufacturer: search.manufacturer,
    location: search.location,
    price: search.price,
  };
}
