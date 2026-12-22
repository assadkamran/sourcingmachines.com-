import type { Metadata } from "next";
import { AuthCard } from "@/components/account/auth-card";
import { ActionForm } from "@/components/forms/action-form";
import { TextField } from "@/components/forms/fields";
import { requestPasswordReset } from "@/features/accounts/actions";
import { safeNext } from "@/lib/validation/account";

export const metadata: Metadata = {
  title: "Forgotten password",
  robots: { index: false },
};

export default function ForgotPasswordPage({
  searchParams,
}: PageProps<"/auth/forgot-password">) {
  return (
    <AuthCard
      title="Forgotten password"
      intro="Enter your email address and we will send a link to choose a new password."
    >
      <ActionForm
        action={requestPasswordReset}
        submitLabel="Send link"
        pendingLabel="Sending"
      >
        <NextField searchParams={searchParams} />
        <TextField
          name="email"
          label="Email"
          type="email"
          autoComplete="username"
          required
        />
      </ActionForm>
    </AuthCard>
  );
}

async function NextField({
  searchParams,
}: Pick<PageProps<"/auth/forgot-password">, "searchParams">) {
  const next = safeNext((await searchParams).next);
  return next && <input type="hidden" name="next" value={next} />;
}
