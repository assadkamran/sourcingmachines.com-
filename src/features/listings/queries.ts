import { cache } from "react";
import { getAllCategories } from "@/features/categories/queries";
import { allRows } from "@/lib/supabase/all-rows";
import { createPublicClient } from "@/lib/supabase/public";
import { countryCodesForWord } from "@/lib/utils/countries";
import { countryName } from "@/lib/utils/format-listing";
import { isSelling } from "@/lib/payments/provider";
import type { Listing, ListingPage, ListingSearch } from "./types";

export const LISTINGS_PER_PAGE = 24;

type PublicClient = Awaited<ReturnType<typeof createPublicClient>>;

// Row level security already hides unpublished listings and listings of suppliers
// that are not approved. The filters repeat that rule so the intent is visible.
function selectListings(supabase: PublicClient) {
  return supabase
    .from("listings")
    .select(
      `id, slug, title, category_id, condition, description, city, province,
      country_code, manufacturer, model, year, price_visibility, currency,
      indicative_price, features, specifications, origin, quantity, lead_time, warranty,
      video_url, is_demo, seo_title, seo_description,
      organizations!inner(slug, name), listing_images(id, path, alt_text, sort_order)`,
      { count: "exact" },
    )
    .eq("status", "approved")
    .eq("organizations.status", "approved")
    .order("published_at", { ascending: false })
    .order("created_at", { ascending: false })
    .order("id");
}

type ListingRow = NonNullable<
  Awaited<ReturnType<typeof selectListings>>["data"]
>[number];

function toListing(row: ListingRow): Listing {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    categoryId: row.category_id,
    supplierSlug: row.organizations.slug,
    supplierName: row.organizations.name,
    condition: row.condition,
    description: row.description,
    location: {
      city: row.city,
      province: row.province,
      country: countryName(row.country_code),
    },
    manufacturer: row.manufacturer,
    model: row.model,
    year: row.year,
    price:
      row.price_visibility === "indicative" &&
      row.currency &&
      row.indicative_price !== null
        ? {
            visibility: "indicative",
            currency: row.currency,
            amount: row.indicative_price,
          }
        : { visibility: "quote_only" },
    features: row.features.split("\n").filter(Boolean),
    // The database checks the shape of every specification.
    specifications: row.specifications as Listing["specifications"],
    images: row.listing_images
      .toSorted((a, b) => a.sort_order - b.sort_order)
      .map(({ path, alt_text }) => ({
        // Demo pictures are files in public/. Uploads go through a route that
        // applies the same visibility rules.
        src: path.startsWith("/images/") ? path : `/listing-images/${path}`,
        alt: alt_text,
      })),
    origin: row.origin,
    quantity: row.quantity,
    leadTime: row.lead_time,
    warranty: row.warranty,
    videoUrl: row.video_url,
    isDemo: row.is_demo,
    offer: null,
    seoTitle: row.seo_title,
    seoDescription: row.seo_description,
  };
}

// Adds the fixed prices of what can be bought. Without them people can still ask for a
// quote, so a problem here does not take the page down.
async function toListings(
  supabase: PublicClient,
  rows: ListingRow[],
): Promise<Listing[]> {
  const listings = rows.map(toListing);
  if (!isSelling() || listings.length === 0) return listings;
  const { data, error } = await supabase.rpc("listing_sales", {
    listing_ids: listings.map(({ id }) => id),
  });
  if (error) {
    console.error("Selling prices did not load", error.message);
    return listings;
  }
  const sales = new Map(data.map((sale) => [sale.listing_id, sale]));
  return listings.map((listing) => {
    const sale = sales.get(listing.id);
    return sale
      ? {
          ...listing,
          offer: {
            price: sale.price,
            shipping: sale.shipping_cost,
            currency: sale.currency,
            countries: sale.countries,
            deliveryTime: sale.delivery_time,
            returnsPolicy: sale.returns_policy,
            taxNote: sale.tax_note,
            isAvailable: sale.is_available,
          },
        }
      : listing;
  });
}

// Every listing is a machine, so these words would only hide good matches.
const ignoredTerms = new Set([
  "machine",
  "machinery",
  "equipment",
  "for",
  "from",
  "in",
  "and",
  "the",
]);

// Letters and numbers only, so a term is safe inside a filter expression.
function toWords(text: string): string[] {
  return text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
}

export async function searchListings({
  query = "",
  categorySlug,
  condition,
  manufacturer,
  location,
  price,
  page = 1,
}: ListingSearch): Promise<ListingPage> {
  const [supabase, categories] = await Promise.all([
    createPublicClient(),
    getAllCategories(),
  ]);
  let request = selectListings(supabase);

  if (categorySlug) {
    const category = categories.find(({ slug }) => slug === categorySlug);
    if (!category) return { listings: [], total: 0, page: 1, pageCount: 1 };
    request = request.in(
      "category_id",
      categories
        .filter(({ id, parentId }) => [id, parentId].includes(category.id))
        .map(({ id }) => id),
    );
  }
  if (condition) request = request.eq("condition", condition);
  if (manufacturer) request = request.eq("manufacturer", manufacturer);
  if (location) request = request.eq("province", location);
  if (price) request = request.eq("price_visibility", price);

  // Drop a plural "s" so "lathes" finds "lathe". Each term has to start a word,
  // which keeps "oven" from matching "woven". Every term must match something.
  const terms = toWords(query)
    .map((term) => (term.length > 3 ? term.replace(/s$/, "") : term))
    .filter((term) => !ignoredTerms.has(term))
    .slice(0, 10);
  for (const term of terms) {
    const matches = [
      `search_vector.fts(simple)."${term}:*"`,
      `search_vector.fts(english)."${term}:*"`,
      `model.ilike.*${term}*`,
    ];
    for (const value of ["new", "used", "refurbished"])
      if (value.startsWith(term)) matches.push(`condition.eq.${value}`);
    const inCountries = countryCodesForWord(term);
    if (inCountries.length)
      matches.push(`country_code.in.(${inCountries.join(",")})`);
    const inCategories = categories.filter(
      ({ name, parentId }) =>
        toWords(name).some((word) => word.startsWith(term)) ||
        toWords(categories.find(({ id }) => id === parentId)?.name ?? "").some(
          (word) => word.startsWith(term),
        ),
    );
    if (inCategories.length)
      matches.push(
        `category_id.in.(${inCategories.map(({ id }) => id).join(",")})`,
      );
    request = request.or(matches.join(","));
  }

  const from = (page - 1) * LISTINGS_PER_PAGE;
  const { data, error, count } = await request.range(
    from,
    from + LISTINGS_PER_PAGE - 1,
  );
  // Past the last page: show the first one instead of an error.
  if (error?.code === "PGRST103" && page > 1)
    return searchListings({
      query,
      categorySlug,
      condition,
      manufacturer,
      location,
      price,
    });
  if (error) throw error;
  const total = count ?? 0;
  return {
    listings: await toListings(supabase, data),
    total,
    page,
    pageCount: Math.max(1, Math.ceil(total / LISTINGS_PER_PAGE)),
  };
}

export const getListingFilterOptions = cache(
  async (): Promise<{ manufacturers: string[]; locations: string[] }> => {
    const supabase = await createPublicClient();
    const { data, error } = await supabase
      .rpc("listing_filter_options")
      .single();
    if (error) throw error;
    return { manufacturers: data.manufacturers, locations: data.provinces };
  },
);

export async function getListingsBySupplier(
  supplierId: string,
  page = 1,
): Promise<ListingPage> {
  const supabase = await createPublicClient();
  const from = (page - 1) * LISTINGS_PER_PAGE;
  const { data, error, count } = await selectListings(supabase)
    .eq("organization_id", supplierId)
    .range(from, from + LISTINGS_PER_PAGE - 1);
  if (error?.code === "PGRST103" && page > 1)
    return getListingsBySupplier(supplierId);
  if (error) throw error;
  const total = count ?? 0;
  return {
    listings: await toListings(supabase, data),
    total,
    page,
    pageCount: Math.max(1, Math.ceil(total / LISTINGS_PER_PAGE)),
  };
}

export async function getRelatedListings(
  listing: Listing,
  limit = 3,
): Promise<Listing[]> {
  const supabase = await createPublicClient();
  const { data, error } = await selectListings(supabase)
    .eq("category_id", listing.categoryId)
    .neq("id", listing.id)
    .limit(limit);
  if (error) throw error;
  return toListings(supabase, data);
}

export async function getLatestListings(limit = 6): Promise<Listing[]> {
  const supabase = await createPublicClient();
  const { data, error } = await selectListings(supabase).limit(limit);
  if (error) throw error;
  return toListings(supabase, data);
}

export const getListingBySlug = cache(
  async (slug: string): Promise<Listing | undefined> => {
    const supabase = await createPublicClient();
    const { data, error } = await selectListings(supabase)
      .eq("slug", slug)
      .maybeSingle();
    if (error) throw error;
    return data ? (await toListings(supabase, [data]))[0] : undefined;
  },
);

// Demo listings are fictional, so search engines are not sent to them.
export async function getSitemapListings() {
  const supabase = await createPublicClient();
  return allRows((from, to) =>
    supabase
      .from("listings")
      .select("slug, updated_at, organizations!inner(status)")
      .eq("status", "approved")
      .eq("organizations.status", "approved")
      .eq("is_demo", false)
      .order("id")
      .range(from, to),
  );
}
