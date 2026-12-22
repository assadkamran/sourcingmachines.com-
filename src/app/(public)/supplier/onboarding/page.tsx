import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CompanyFields } from "@/components/account/company-fields";
import { Invitations } from "@/components/account/invitations";
import { ActionForm } from "@/components/forms/action-form";
import { buttonStyles } from "@/components/ui/button-styles";
import { NoticePage } from "@/components/ui/notice-page";
import { linkStyles, Panel } from "@/components/ui/panels";
import { registerCompany } from "@/features/suppliers/actions";
import { getMemberships, getSession } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: "Sell machinery",
  description:
    "Register a company in China that supplies machinery. An administrator reviews every company before it is public.",
};

export default function SupplierOnboardingPage() {
  return (
    <NoticePage
      title="Register your company"
      intro="For suppliers based in China. An administrator reviews every company before it is public. Approval means the submission was reviewed. It does not certify the company."
    >
      <div className="mt-8 grid max-w-3xl gap-6">
        <Suspense fallback={<p role="status">Loading</p>}>
          <Registration />
        </Suspense>
      </div>
      <h2 className="mt-12 text-2xl font-bold">What to have ready</h2>
      <ul className="mt-4 max-w-[60ch] list-disc space-y-2 pl-5 leading-relaxed text-ink-soft marker:text-machine">
        <li>Your company name, location and the machines you supply</li>
        <li>
          For each machine: condition, maker, model, year and specifications
        </li>
        <li>Your own pictures of the machine you are selling</li>
        <li>An indicative price, or a note that buyers should ask for one</li>
      </ul>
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
      role === "owner" && ["pending", "rejected"].includes(status),
  );
  return (
    <>
      <Invitations />
      {waiting ? (
        <Panel
          title={`${waiting.name} is not approved yet`}
          intro="You can register another company after this one is approved."
        >
          <Link href="/supplier/dashboard" className={linkStyles}>
            Go to Selling
          </Link>
        </Panel>
      ) : (
        <Panel title="Company details">
          <ActionForm action={registerCompany} submitLabel="Send for review">
            <CompanyFields />
          </ActionForm>
        </Panel>
      )}
    </>
  );
}
