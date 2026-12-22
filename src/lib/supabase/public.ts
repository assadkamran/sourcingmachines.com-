import "server-only";
import { createClient } from "@supabase/supabase-js";
import { connection } from "next/server";
import type { Database } from "@/types/database";

// Reads the catalogue as an anonymous visitor, even when an admin or supplier is
// signed in, so public pages can only show what the public may see. Nothing is
// cached: a listing that is unpublished or suspended disappears at once.
export async function createPublicClient() {
  await connection();
  return createClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      auth: { persistSession: false, autoRefreshToken: false },
      // Fail quickly. The default retries keep visitors waiting 7 seconds before
      // they see the error page and its "Try again" button.
      db: { retry: false, timeout: 5000 },
      global: {
        fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }),
      },
    },
  );
}
