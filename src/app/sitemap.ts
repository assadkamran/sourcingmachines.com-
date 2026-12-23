import type { MetadataRoute } from "next";
import { getAllCategories } from "@/features/categories/queries";
import { getSitemapListings } from "@/features/listings/queries";
import { getSitemapSuppliers } from "@/features/organizations/queries";
import { absoluteUrl } from "@/lib/seo";

// Read on every request, so an unpublished listing leaves at once. If the database
// does not answer this fails, which search engines retry. An empty file would tell
// them that every page is gone.
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [categories, listings, suppliers] = await Promise.all([
    getAllCategories(),
    getSitemapListings(),
    getSitemapSuppliers(),
  ]);
  return [
    ...["/", "/machines", "/about"].map((path) => ({ url: absoluteUrl(path) })),
    ...categories.map(({ slug }) => ({
      url: absoluteUrl(`/categories/${slug}`),
    })),
    ...suppliers.map(({ slug, updated_at }) => ({
      url: absoluteUrl(`/suppliers/${slug}`),
      lastModified: updated_at,
    })),
    ...listings.map(({ slug, updated_at }) => ({
      url: absoluteUrl(`/machines/${slug}`),
      lastModified: updated_at,
    })),
  ];
}
