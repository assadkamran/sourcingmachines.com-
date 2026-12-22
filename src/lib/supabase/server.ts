import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { Database } from "@/types/database";

// A service that hangs should end in an error page, not an endless wait.
const fetchWithTimeout: typeof fetch = (input, init) => {
  const isUpload = String(input).includes("/storage/v1/");
  return fetch(input, {
    ...init,
    signal: init?.signal ?? AbortSignal.timeout(isUpload ? 60_000 : 10_000),
  });
};

// Acts as the signed-in user, so row level security applies to every query.
// Do not put a secret key here.
export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      global: { fetch: fetchWithTimeout },
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll(cookiesToSet) {
          try {
            for (const { name, value, options } of cookiesToSet) {
              cookieStore.set(name, value, options);
            }
          } catch {
            // Pages cannot set cookies. src/proxy.ts refreshes the session.
          }
        },
      },
    },
  );
}
