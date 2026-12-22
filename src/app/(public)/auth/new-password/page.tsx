import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { AuthCard } from "@/components/account/auth-card";
import { ActionForm } from "@/components/forms/action-form";
import { TextField } from "@/components/forms/fields";
import { linkStyles } from "@/components/ui/panels";
import { changePassword } from "@/features/accounts/actions";
import { getSession } from "@/lib/auth/session";
import { MIN_PASSWORD_LENGTH, safeNext } from "@/lib/validation/account";

export const metadata: Metadata = {
  title: "New password",
  robots: { index: false },
};

export default function NewPasswordPage() {
  return (
    <AuthCard title="Choose a new password">
      <NewPasswordForm />
    </AuthCard>
  );
}

async function NewPasswordForm() {
  const { user } = await getSession();
  if (!user)
    return (
      <p>
        This page needs a link from your email.{" "}
        <Link href="/auth/forgot-password" className={linkStyles}>
          Ask for a new link
        </Link>
      </p>
    );
  const next = safeNext((await cookies()).get("return_to")?.value);
  return (
    <>
      <p className="break-words">
        Account: <strong>{user.email}</strong>
      </p>
      <ActionForm
        action={changePassword}
        submitLabel="Save password"
        resetOnSuccess
      >
        <TextField
          name="password"
          label="New password"
          type="password"
          autoComplete="new-password"
          required
          minLength={MIN_PASSWORD_LENGTH}
          hint={`At least ${MIN_PASSWORD_LENGTH} characters`}
        />
        <TextField
          name="repeat"
          label="Repeat the new password"
          type="password"
          autoComplete="new-password"
          required
        />
      </ActionForm>
      <p>
        <Link href={next ?? "/account"} className={linkStyles}>
          {next ? "Continue where you left off" : "Go to your account"}
        </Link>
      </p>
    </>
  );
}
