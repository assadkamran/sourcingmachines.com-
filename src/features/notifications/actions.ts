"use server";

import { revalidatePath } from "next/cache";
import { type ActionState, failed } from "@/lib/actions/result";
import { requireUser } from "@/lib/auth/session";

export async function markAllRead(): Promise<ActionState> {
  const { supabase } = await requireUser("/account/notifications");
  const { error } = await supabase.rpc("mark_notifications_read");
  if (error) return failed(error);
  revalidatePath("/", "layout");
  return {};
}
