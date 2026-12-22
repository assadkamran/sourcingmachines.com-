import Link from "next/link";
import { Invitations } from "@/components/account/invitations";
import { ProfileForm } from "@/components/account/profile-form";
import { linkStyles, PageHeading, Panel } from "@/components/ui/panels";
import { requireUser } from "@/lib/auth/session";

export const metadata = { title: "Account" };

export default async function AccountPage() {
  const { supabase, user } = await requireUser("/account");
  const { data: profile, error } = await supabase
    .from("profiles")
    .select("full_name, company_name, country_code")
    .eq("id", user.id)
    .single();
  if (error) throw error;

  return (
    <>
      <PageHeading title="Account" />
      <div className="grid max-w-3xl gap-6">
        <Invitations />
        <Panel title="Your profile">
          <ProfileForm profile={profile} />
        </Panel>
        <Panel title="Sign-in details">
          <p className="break-words">Email: {user.email}</p>
          <p className="mt-3">
            <Link href="/auth/new-password" className={linkStyles}>
              Change password
            </Link>
          </p>
        </Panel>
      </div>
    </>
  );
}
