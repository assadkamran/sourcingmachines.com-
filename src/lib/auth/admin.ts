import "server-only";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { getSession } from "@/lib/auth/session";

// Whether this account is an administrator, and whether this session was confirmed
// with an authenticator code. Only the code page and requireAdmin use this.
export const getAdminAccess = cache(async () => {
  // Reads the session first: that marks the page as never prerendered.
  const { supabase, user } = await getSession();
  if (process.env.ADMIN_ENABLED !== "true") notFound();
  if (!user) redirect("/auth/sign-in?next=/admin");
  const { data, error } = await supabase.rpc("admin_access");
  if (error) throw error;
  const access =
    data === "full" || data === "code_needed" ? data : ("none" as const);
  return { supabase, user, access };
});

// Call this first in every admin page and server action. Checking only in the
// layout is not enough: layouts do not run again on navigation or for actions.
// The database asks for the code too, so skipping this page gains nothing.
export const requireAdmin = cache(async () => {
  const { supabase, user, access } = await getAdminAccess();
  if (access === "none") redirect("/account");
  if (access === "code_needed") redirect("/admin/verify");
  return { supabase, user };
});
