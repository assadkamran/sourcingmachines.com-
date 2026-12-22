import { isAuthRetryableFetchError } from "@supabase/supabase-js";

// Tells "the sign-in service did not answer" apart from "nobody is signed in".
// Without this, a database outage looks like being signed out.
export const isOutage = (error: unknown): boolean =>
  isAuthRetryableFetchError(error) ||
  ((error as { status?: number } | null)?.status ?? 0) >= 500;
