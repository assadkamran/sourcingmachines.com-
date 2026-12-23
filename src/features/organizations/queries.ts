import { cache } from "react";
import { allRows } from "@/lib/supabase/all-rows";
import { createPublicClient } from "@/lib/supabase/public";
import { countryName } from "@/lib/utils/format-listing";
import { getAllCategories } from "@/features/categories/queries";
import type { Supplier, SupplierExtras } from "./types";

export const getSupplierBySlug = cache(
  async (slug: string): Promise<Supplier | undefined> => {
    const supabase = await createPublicClient();
    const { data, error } = await supabase
      .from("organizations")
      .select(
        "id, slug, name, summary, city, province, country_code, approved_at, is_demo, seo_title, seo_description",
      )
      .eq("slug", slug)
      .eq("status", "approved")
      .maybeSingle();
    if (error) throw error;
    if (!data) return undefined;
    return {
      id: data.id,
      slug: data.slug,
      name: data.name,
      summary: data.summary,
      location: {
        city: data.city,
        province: data.province,
        country: countryName(data.country_code),
      },
      approvedAt: data.approved_at,
      isDemo: data.is_demo,
      seoTitle: data.seo_title,
      seoDescription: data.seo_description,
    };
  },
);

// Read as a visitor: the database returns only what is approved and public.
export async function getSupplierExtras(
  supplierId: string,
): Promise<SupplierExtras> {
  const supabase = await createPublicClient();
  const [files, links, contact, categories, used] = await Promise.all([
    supabase
      .from("organization_files")
      .select("id, kind, path, title")
      .eq("organization_id", supplierId)
      .order("created_at"),
    supabase
      .from("organization_links")
      .select("id, platform, url")
      .eq("organization_id", supplierId)
      .order("created_at"),
    supabase
      .rpc("company_contact", { organization_id: supplierId })
      .maybeSingle(),
    getAllCategories(),
    allRows((from, to) =>
      supabase
        .from("listings")
        .select("category_id")
        .eq("organization_id", supplierId)
        .eq("status", "approved")
        .order("id")
        .range(from, to),
    ),
  ]);
  const error = files.error ?? links.error ?? contact.error;
  if (error) throw error;
  const usedIds = new Set(used.map(({ category_id }) => category_id));
  const shown = files.data!.map(({ path, ...file }) => ({
    ...file,
    url: `/supplier-files/${path}`,
  }));
  return {
    photos: shown.filter(({ kind }) => kind === "photo"),
    credentials: shown.filter(({ kind }) => kind !== "photo"),
    links: links.data!,
    contact: contact.data,
    categories: categories
      .filter(({ id }) => usedIds.has(id))
      .map(({ name }) => name),
  };
}

// Demo suppliers are fictional, so search engines are not sent to them.
export async function getSitemapSuppliers() {
  const supabase = await createPublicClient();
  return allRows((from, to) =>
    supabase
      .from("organizations")
      .select("slug, updated_at")
      .eq("status", "approved")
      .eq("is_demo", false)
      .order("id")
      .range(from, to),
  );
}
