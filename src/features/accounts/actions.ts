"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  type ActionState,
  failed,
  invalid,
  notSaved,
} from "@/lib/actions/result";
import { homePath, requireUser } from "@/lib/auth/session";
import { allow, forgive, visitorAddress } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";
import {
  emailLinkSchema,
  emailSchema,
  newPasswordSchema,
  profileSchema,
  safeNext,
  signInSchema,
  signUpSchema,
} from "@/lib/validation/account";

const tooMany = "Too many attempts. Wait a few minutes, then try again.";
const RETURN_COOKIE = "return_to";
const isRateLimit = (code?: string) => code?.endsWith("rate_limit") ?? false;

export async function signUp(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const input = signUpSchema.safeParse(Object.fromEntries(form));
  if (!input.success) return invalid(input.error);
  const { email, password, intent } = input.data;
  if (!allow("signUpPerVisitor", await visitorAddress()))
    return { errors: [tooMany] };

  const supabase = await createClient();
  const { error } = await supabase.auth.signUp({
    email,
    password,
    // Kept with the account, so the confirmation link leads back to the wanted page
    // even when it is opened on another device.
    options: { data: { intent, next: safeNext(form.get("next")) } },
  });
  if (error?.code === "weak_password")
    return { errors: ["This password is too easy to guess. Choose another."] };
  if (isRateLimit(error?.code)) return { errors: [tooMany] };
  if (error?.code === "signup_disabled")
    return { errors: ["New accounts are closed on this site."] };
  // The same answer when the address already has an account, so this form does
  // not reveal who is registered.
  if (error && error.code !== "user_already_exists") {
    console.error("Sign-up failed", error.code);
    return { errors: ["The account was not created. Try again."] };
  }
  return {
    success:
      "Check your email. Open the link we sent to confirm your address. If you already have an account, sign in instead.",
  };
}

export async function signIn(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const input = signInSchema.safeParse(Object.fromEntries(form));
  if (!input.success) return invalid(input.error);
  const visitor = await visitorAddress();
  const person = `${visitor} ${input.data.email}`;
  if (!allow("signInPerVisitor", visitor) || !allow("signInPerPerson", person))
    return { errors: [tooMany] };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword(input.data);
  if (error) {
    // Only returned when the password was right.
    if (error.code === "email_not_confirmed")
      return {
        errors: [
          "Confirm your email address first. Use the link we sent you, or ask for a new one below.",
        ],
      };
    if (isRateLimit(error.code)) return { errors: [tooMany] };
    if (error.code !== "invalid_credentials") {
      console.error("Sign-in failed", error.code);
      return { errors: ["Sign-in did not work. Try again."] };
    }
    return { errors: ["The email address or password is wrong."] };
  }
  forgive("signInPerPerson", person);
  redirect(safeNext(form.get("next")) ?? (await homePath(supabase, data.user)));
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/auth/sign-in");
}

// The answer is the same for every address, so it does not show who is registered.
async function mayEmail(email: string): Promise<boolean> {
  return (
    allow("emailPerVisitor", await visitorAddress()) &&
    allow("emailPerAddress", email)
  );
}

export async function resendConfirmation(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const input = emailSchema.safeParse(Object.fromEntries(form));
  if (!input.success) return invalid(input.error);
  if (!(await mayEmail(input.data.email))) return { errors: [tooMany] };
  const supabase = await createClient();
  const { error } = await supabase.auth.resend({
    type: "signup",
    email: input.data.email,
  });
  if (error) console.error("Confirmation email not sent", error.code);
  return {
    success:
      "If this address is waiting to be confirmed, a new link is on its way.",
  };
}

export async function requestPasswordReset(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const input = emailSchema.safeParse(Object.fromEntries(form));
  if (!input.success) return invalid(input.error);
  if (!(await mayEmail(input.data.email))) return { errors: [tooMany] };
  // The new-password page offers the way back, in this browser only.
  const next = safeNext(form.get("next"));
  const jar = await cookies();
  if (next)
    jar.set(RETURN_COOKIE, next, {
      httpOnly: true,
      sameSite: "lax",
      path: "/auth",
      maxAge: 3600,
    });
  else jar.delete({ name: RETURN_COOKIE, path: "/auth" });
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(input.data.email);
  if (error) console.error("Reset email not sent", error.code);
  return {
    success:
      "If this address has an account, a link to choose a new password is on its way.",
  };
}

// Runs when the person presses the button, not when the link is opened. Mail
// scanners open links, and each link works only once.
export async function confirmEmailLink(
  tokenHash: string,
  type: string,
): Promise<ActionState> {
  const input = emailLinkSchema.safeParse({ token_hash: tokenHash, type });
  const supabase = await createClient();
  const { data, error } = input.success
    ? await supabase.auth.verifyOtp(input.data)
    : { data: null, error: true };
  if (error || !data?.user)
    return { errors: ["This link has expired or was already used."] };
  redirect(
    type === "recovery"
      ? "/auth/new-password"
      : (safeNext(data.user.user_metadata.next) ??
          (await homePath(supabase, data.user))),
  );
}

export async function changePassword(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const { supabase } = await requireUser();
  const input = newPasswordSchema.safeParse(Object.fromEntries(form));
  if (!input.success) return invalid(input.error);

  const { error } = await supabase.auth.updateUser({
    password: input.data.password,
  });
  if (error) {
    const messages: Record<string, string> = {
      same_password: "Choose a password you are not using now.",
      weak_password: "This password is too easy to guess. Choose another.",
      insufficient_aal:
        "Open /admin and enter your authenticator code first, then choose the new password.",
      reauthentication_needed:
        "You signed in a while ago. Sign out, then use the forgotten password link.",
    };
    if (!messages[error.code ?? ""])
      console.error("Password change failed", error.code);
    return {
      errors: [
        messages[error.code ?? ""] ??
          "The password was not changed. Try again.",
      ],
    };
  }
  // Whoever else was signed in with the old password is signed out.
  await supabase.auth.signOut({ scope: "others" });
  return { success: "Password changed. Other devices were signed out." };
}

export async function saveProfile(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const { supabase, user } = await requireUser();
  const input = profileSchema.safeParse(Object.fromEntries(form));
  if (!input.success) return invalid(input.error);
  const { data, error } = await supabase
    .from("profiles")
    .update(input.data)
    .eq("id", user.id)
    .select("id")
    .maybeSingle();
  if (error) return failed(error);
  if (!data) return notSaved;
  revalidatePath("/", "layout");
  return { success: "Profile saved." };
}
