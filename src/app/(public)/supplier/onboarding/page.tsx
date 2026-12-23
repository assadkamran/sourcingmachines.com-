import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CompanyFields } from "@/components/account/company-fields";
import { Invitations } from "@/components/account/invitations";
import { ActionForm } from "@/components/forms/action-form";
import { buttonStyles } from "@/components/ui/button-styles";
import { NoticePage } from "@/components/ui/notice-page";
import { linkStyles, Panel } from "@/components/ui/panels";
import { startApplication } from "@/features/suppliers/company-actions";
import { getMemberships, getSession } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: "Sell machinery",
  description:
    "Register a company that supplies machinery. An administrator reviews every company before it is public.",
};

export default function SupplierOnboardingPage() {
  return (
    <NoticePage
      title="Register your company"
      intro="For companies that supply machinery, mainly from China. An administrator reviews every company before it is public. Approval means the submission was reviewed. It does not certify the company."
    >
      <div className="mt-8 grid max-w-3xl gap-6">
        <Suspense fallback={<p role="status">Loading</p>}>
          <Registration />
        </Suspense>
      </div>
      <h2 className="mt-12 text-2xl font-bold">What to have ready</h2>
      <ul className="mt-4 max-w-[60ch] list-disc space-y-2 pl-5 leading-relaxed text-ink-soft marker:text-machine">
        <li>Your official company email, to create the account</li>
        <li>Company name, registration number and country</li>
        <li>A contact person and phone number</li>
        <li>
          Optional: factory photos, business license, certificates, awards and
          links
        </li>
      </ul>
      <h2 className="mt-12 text-2xl font-bold">How it works</h2>
      <ol className="mt-4 max-w-[60ch] list-decimal space-y-2 pl-5 leading-relaxed text-ink-soft marker:text-machine">
        <li>Create an account and confirm your email address.</li>
        <li>Fill in the company details. Save a draft whenever you like.</li>
        <li>Check the preview and send it for review.</li>
        <li>
          An administrator approves it, asks for changes or explains why not.
        </li>
        <li>
          After approval you can add machinery. Each listing is reviewed as
          well.
        </li>
      </ol>
      <Link href="/#selling" className={buttonStyles("outline", "mt-8")}>
        How approval will work
      </Link>
    </NoticePage>
  );
}

async function Registration() {
  const { user } = await getSession();
  if (!user)
    return (
      <div className="flex flex-wrap gap-3">
        <Link
          href="/auth/sign-up?intent=supplier"
          className={buttonStyles("machine")}
        >
          Create an account to start
        </Link>
        <Link
          href="/auth/sign-in?next=/supplier/onboarding"
          className={buttonStyles("outline")}
        >
          Sign in
        </Link>
      </div>
    );

  const companies = await getMemberships();
  const waiting = companies.find(
    ({ role, status }) =>
      role === "owner" && status !== "approved" && status !== "suspended",
  );
  return (
    <>
      <Invitations />
      {waiting ? (
        <Panel
          title={`${waiting.name} is not approved yet`}
          intro="You can register another company after this one is approved."
        >
          <Link href={`/supplier/company/${waiting.id}`} className={linkStyles}>
            Continue your application
          </Link>
        </Panel>
      ) : (
        <Panel
          title="Company details"
          intro="Save a private draft first. On the next page you can add photos and documents, see a preview and send it for review."
        >
          <ActionForm
            action={startApplication}
            submitLabel="Save draft and continue"
          >
            <CompanyFields email={user.email ?? ""} />
          </ActionForm>
        </Panel>
      )}
    </>
  );
}
