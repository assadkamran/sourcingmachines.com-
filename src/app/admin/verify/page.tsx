import { notFound, redirect } from "next/navigation";
import { CodeForm } from "@/components/admin/code-form";
import { CodeSetup } from "@/components/admin/code-setup";
import { AuthCard } from "@/components/account/auth-card";
import { signOut } from "@/features/accounts/actions";
import { getAdminAccess } from "@/lib/auth/admin";

export const metadata = { title: "Confirm it is you" };

export default function AdminVerifyPage() {
  return (
    <main className="flex-1 bg-shop">
      <AuthCard title="Confirm it is you">
        <VerifyStep />
      </AuthCard>
    </main>
  );
}

async function VerifyStep() {
  const { supabase, access } = await getAdminAccess();
  if (access === "none") notFound();
  if (access === "full") redirect("/admin");
  const { data, error } = await supabase.auth.mfa.listFactors();
  if (error) throw error;
  const factor = data.totp[0];

  return (
    <>
      {factor ? (
        <>
          <p>Enter the code your authenticator app shows for this site.</p>
          <CodeForm factorId={factor.id} />
        </>
      ) : (
        <CodeSetup />
      )}
      <form action={signOut}>
        <button type="submit" className="min-h-11 font-semibold underline">
          Sign out
        </button>
      </form>
    </>
  );
}
