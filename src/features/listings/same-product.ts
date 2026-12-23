import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ActionState } from "@/lib/actions/result";
import type { Database } from "@/types/database";

type Product = {
  title: string;
  manufacturer: string | null;
  model: string | null;
  condition: Database["public"]["Enums"]["listing_condition"];
};

// A warning when the supplier already has this product, or null to go on. "Save anyway"
// sends back which products were shown, so a different match after a change warns again.
export async function warnSameProduct(
  supabase: SupabaseClient<Database>,
  {
    organizationId,
    product,
    form,
    message,
    path,
  }: {
    organizationId: string;
    product: Product;
    form: FormData;
    message: string;
    path: string;
  },
): Promise<ActionState | null> {
  const { data, error } = await supabase.rpc("same_products", {
    organization: organizationId,
    title: product.title,
    manufacturer: product.manufacturer ?? "",
    model: product.model ?? "",
    condition: product.condition,
  });
  if (error) {
    // The check only helps. Without it the product can still be saved.
    console.error("Same products were not looked up", error.message);
    return null;
  }
  const seen = String(form.get("same_products") ?? "").split(",");
  if (data.every(({ id }) => seen.includes(id))) return null;
  return {
    warning: {
      message,
      links: data.map(({ id, title, status }) => ({
        href: `${path}/${id}`,
        label: title,
        note: status,
      })),
      confirmLabel: "Save anyway",
      name: "same_products",
      value: data.map(({ id }) => id).join(","),
    },
  };
}
