import type { Metadata } from "next";
import { AuthCard } from "@/components/account/auth-card";
import { ActionForm } from "@/components/forms/action-form";
import { TextField } from "@/components/forms/fields";
import {
  confirmEmailLink,
  resendConfirmation,
} from "@/features/accounts/actions";
import { emailLinkSchema } from "@/lib/validation/account";

export const metadata: Metadata = {
  title: "Confirm your email",
  robots: { index: false },
  // The address holds a one-time token, so do not pass it on to other sites.
  referrer: "no-referrer",
};

export default function ConfirmPage({
  searchParams,
}: PageProps<"/auth/confirm">) {
  return (
    <AuthCard title="Confirm your email">
      <ConfirmForm searchParams={searchParams} />
    </AuthCard>
  );
}

async function ConfirmForm({
  searchParams,
}: Pick<PageProps<"/auth/confirm">, "searchParams">) {
  const link = emailLinkSchema.safeParse(await searchParams);

  if (link.success) {
    const { token_hash, type } = link.data;
    return (
      <>
        <p>
          {type === "recovery"
            ? "Continue to choose a new password."
            : "Confirm that this email address is yours."}
        </p>
        <ActionForm
          action={confirmEmailLink.bind(null, token_hash, type)}
          submitLabel={type === "recovery" ? "Continue" : "Confirm"}
          pendingLabel="Checking the link"
        />
      </>
    );
  }
  return (
    <>
      <p>Enter your email address and we will send a new confirmation link.</p>
      <ActionForm
        action={resendConfirmation}
        submitLabel="Send link"
        pendingLabel="Sending"
      >
        <TextField
          name="email"
          label="Email"
          type="email"
          autoComplete="username"
          required
        />
      </ActionForm>
    </>
  );
}
