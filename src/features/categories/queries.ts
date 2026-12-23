import { connection } from "next/server";
import { cache } from "react";
import { createPublicClient } from "@/lib/supabase/public";
import type { Category } from "./types";

// Every active category, main ones and subcategories, in display order.
export const getAllCategories = cache(async (): Promise<Category[]> => {
  const supabase = await createPublicClient();
  const { data, error } = await supabase
    .from("categories")
    .select(
      "id, parent_id, slug, name, short_name, description, image_path, image_alt, seo_title, seo_description",
    )
    .eq("is_active", true)
    .order("sort_order")
    .order("name");
  if (error) throw error;

  return data.map((row) => {
    const parent = data.find(({ id }) => id === row.parent_id);
    const path = row.image_path ?? parent?.image_path;
    return {
      id: row.id,
      parentId: row.parent_id,
      slug: row.slug,
      name: row.name,
      shortName: row.short_name ?? row.name,
      description: row.description,
      subcategories: data
        .filter(({ parent_id }) => parent_id === row.id)
        .map(({ slug, name }) => ({ slug, name })),
      seoTitle: row.seo_title,
      seoDescription: row.seo_description,
      image: path
        ? { src: path, alt: row.image_alt ?? parent?.image_alt ?? "" }
        : null,
    };
  });
});

export async function getCategories(): Promise<Category[]> {
  return (await getAllCategories()).filter(({ parentId }) => !parentId);
}

// For the header and footer. A database problem there should not take down
// pages that do not need the catalogue.
export async function getMenuCategories(): Promise<Category[]> {
  // Outside the try block: Next.js uses this call to stop prerendering.
  await connection();
  try {
    return await getCategories();
  } catch (error) {
    console.error("Menu categories did not load", error);
    return [];
  }
}

export async function getCategoryBySlug(
  slug: string,
): Promise<Category | undefined> {
  return (await getAllCategories()).find((category) => category.slug === slug);
}
