import { cache } from "react";
import { createPublicClient } from "@/lib/supabase/public";
import { countryName } from "@/lib/utils/format-listing";
import type { Supplier } from "./types";

export const getSupplierBySlug = cache(
  async (slug: string): Promise<Supplier | undefined> => {
    const supabase = await createPublicClient();
    const { data, error } = await supabase
      .from("organizations")
      .select("id, slug, name, summary, city, province, country_code, is_demo")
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
      isDemo: data.is_demo,
    };
  },
);
