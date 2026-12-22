"use server";

import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import type { ActionState } from "@/lib/actions/result";
import { getAdminAccess } from "@/lib/auth/admin";
import { allow, forgive } from "@/lib/rate-limit";

export type SetupState = ActionState & {
  setup?: { factorId: string; qrCode: string; secret: string };
};

const codeSchema = z
  .string()
  .transform((value) => value.replace(/\s/g, ""))
  .pipe(z.string().regex(/^\d{6}$/, "Enter the 6 digits from your app"));

async function requireAdminAccount() {
  const { supabase, user, access } = await getAdminAccess();
  if (access === "none") notFound();
  return { supabase, user };
}

// Step 1, first time only: creates the secret the authenticator app needs.
export async function startCodeSetup(): Promise<SetupState> {
  const { supabase } = await requireAdminAccount();
  const factors = await supabase.auth.mfa.listFactors();
  if (factors.error) return { errors: ["Setup did not start. Try again."] };
  if (factors.data.totp.length > 0) redirect("/admin/verify");
  // Left over from a setup that was not finished.
  for (const { id } of factors.data.all)
    await supabase.auth.mfa.unenroll({ factorId: id });
  const { data, error } = await supabase.auth.mfa.enroll({
    factorType: "totp",
    issuer: "SourcingMachines",
  });
  if (error) {
    console.error("Authenticator setup failed", error.code);
    return { errors: ["Setup did not start. Try again."] };
  }
  return {
    setup: {
      factorId: data.id,
      qrCode: data.totp.qr_code,
      secret: data.totp.secret,
    },
  };
}

// Step 2, and every later sign-in.
export async function verifyAdminCode(
  factorId: string,
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const { supabase, user } = await requireAdminAccount();
  const code = codeSchema.safeParse(form.get("code"));
  const factor = z.uuid().safeParse(factorId);
  if (!code.success || !factor.success)
    return { errors: ["Enter the 6 digits from your app"] };
  if (!allow("adminCode", user.id))
    return {
      errors: ["Too many attempts. Wait 15 minutes, then try again."],
    };
  const { error } = await supabase.auth.mfa.challengeAndVerify({
    factorId: factor.data,
    code: code.data,
  });
  if (error)
    return {
      errors: ["This code did not work. Wait for the next one and try again."],
    };
  forgive("adminCode", user.id);
  redirect("/admin");
}
