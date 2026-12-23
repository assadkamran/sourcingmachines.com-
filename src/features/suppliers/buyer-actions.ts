"use server";

import { revalidatePath } from "next/cache";
import { type ActionState, failed, invalid } from "@/lib/actions/result";
import { requireUser } from "@/lib/auth/session";
import { idSchema } from "@/lib/validation/admin";

// Adds or removes the signed-in person's own favorite or follow.
async function mark(
  table: "supplier_favorites" | "supplier_follows",
  organizationId: string,
  isOn: boolean,
): Promise<ActionState> {
  const { supabase, user } = await requireUser("/buyer/suppliers");
  const id = idSchema.safeParse(organizationId);
  if (!id.success) return invalid(id.error);
  const { error } =
    isOn === true
      ? await supabase.from(table).insert({ organization_id: id.data })
      : await supabase
          .from(table)
          .delete()
          .eq("organization_id", id.data)
          .eq("user_id", user.id);
  // Pressed twice, or in another tab: it is already on the list.
  if (error && error.code !== "23505")
    return error.code === "42501"
      ? { errors: ["You cannot do this for this supplier."] }
      : failed(error);
  revalidatePath("/", "layout");
  return {};
}

export async function setFavorite(organizationId: string, isOn: boolean) {
  return mark("supplier_favorites", organizationId, isOn);
}

export async function setFollow(organizationId: string, isOn: boolean) {
  return mark("supplier_follows", organizationId, isOn);
}
