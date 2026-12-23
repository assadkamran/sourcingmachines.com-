import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard } from "@/components/account/auth-card";
import {
  ClaimCodeField,
  RememberClaimCode,
} from "@/components/account/claim-code";
import { ActionForm } from "@/components/forms/action-form";
import { buttonStyles } from "@/components/ui/button-styles";
import { claimCompany } from "@/features/suppliers/actions";
import { getSession } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: "Take over your company page",
  robots: { index: false },
  referrer: "no-referrer",
};

export default function ClaimPage() {
  return (
    <AuthCard
      title="Take over your company page"
      intro="We prepared a page for your company. You become its owner, and its listings and quote requests stay as they are."
    >
      <Claim />
    </AuthCard>
  );
}

async function Claim() {
  const { user } = await getSession();
  if (!user)
    return (
      <>
        <RememberClaimCode />
        <p>
          Sign in with the email address your link was made for. If you create a
          new account, confirm your address and then open the link again.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link
            href="/auth/sign-in?next=/supplier/claim"
            className={buttonStyles("machine")}
          >
            Sign in
          </Link>
          <Link
            href="/auth/sign-up?intent=supplier&next=/supplier/claim"
            className={buttonStyles("outline")}
          >
            Create an account
          </Link>
        </div>
      </>
    );

  return (
    <>
      <p className="break-words">You are signed in as {user.email}.</p>
      <ActionForm
        action={claimCompany}
        submitLabel="Take over company"
        pendingLabel="Checking the code"
      >
        <ClaimCodeField />
      </ActionForm>
    </>
  );
}
