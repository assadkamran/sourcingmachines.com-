import type { Metadata } from "next";
import { Suspense } from "react";
import { AccountNav } from "@/components/account/account-nav";
import { PublicShell } from "@/components/navigation/public-shell";
import { signOut } from "@/features/accounts/actions";

export const metadata: Metadata = { robots: { index: false, follow: false } };

// No data here. Each page checks the session before it reads anything.
export default function AccountLayout({ children }: LayoutProps<"/">) {
  return (
    <PublicShell>
      <div className="border-b border-line bg-white">
        <div className="page-width flex min-h-12 flex-wrap items-center justify-between gap-x-6">
          <Suspense>
            <AccountNav />
          </Suspense>
          <form action={signOut}>
            <button
              type="submit"
              className="min-h-12 font-semibold hover:underline"
            >
              Sign out
            </button>
          </form>
        </div>
      </div>
      <div className="bg-shop">
        <div className="page-width min-h-[50vh] py-8 lg:py-10">
          <Suspense fallback={<p role="status">Loading</p>}>
            {children}
          </Suspense>
        </div>
      </div>
    </PublicShell>
  );
}
