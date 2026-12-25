import "server-only";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import { isOutage } from "@/lib/auth/outage";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database";

export const getSession = cache(async () => {
  // Session checks read the clock, so these pages are never prerendered.
  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  // Show the error page with its retry button, not the sign-in page.
  if (error && isOutage(error)) throw error;
  return { supabase, user: data.user };
});

// Call one of these first in every signed-in page and server action. Checking
// only in a layout is not enough: layouts do not run again on navigation.
export async function requireUser(next?: string) {
  const { supabase, user } = await getSession();
  if (!user) redirect(`/auth/sign-in${next ? `?next=${next}` : ""}`);
  return { supabase, user };
}

export const getMemberships = cache(async () => {
  const { supabase, user } = await requireUser("/supplier/dashboard");
  const { data, error } = await supabase
    .from("organization_members")
    .select("role, organizations(id, slug, name, status, country_code)")
    // Colleagues are visible too, so ask for this person only.
    .eq("user_id", user.id)
    .order("created_at");
  if (error) throw error;
  return data.map(({ role, organizations }) => ({ role, ...organizations }));
});

// The first page after sign-in. Everyone can reach the other side from there.
export async function homePath(
  supabase: SupabaseClient<Database>,
  user: User,
): Promise<string> {
  if (process.env.ADMIN_ENABLED === "true") {
    const { data: access } = await supabase.rpc("admin_access");
    if (access === "code_needed") return "/admin/verify";
    if (access === "full") return "/admin";
  }
  const { data } = await supabase
    .from("profiles")
    .select("intent")
    .eq("id", user.id)
    .maybeSingle();
  return data?.intent === "supplier"
    ? "/supplier/dashboard"
    : "/buyer/dashboard";
}
