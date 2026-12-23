import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { AdminMenu } from "@/components/admin/admin-menu";
import { AdminNav } from "@/components/admin/admin-nav";
import { linkStyles } from "@/components/ui/panels";
import { Wordmark } from "@/components/ui/wordmark";
import { signOut } from "@/features/accounts/actions";
import { getSession } from "@/lib/auth/session";

// Shows only the person's own address. Each page calls requireAdmin() before it
// reads anything.
export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div className="flex flex-1 bg-shop">
      <a
        href="#main"
        className="sr-only z-20 rounded-sm bg-signal px-4 py-3 font-semibold text-ink focus:not-sr-only focus:absolute focus:top-2 focus:left-2"
      >
        Skip to main content
      </a>
      <div
        data-surface="machine"
        className="w-68 shrink-0 bg-machine-deep text-white max-lg:hidden"
      >
        <div className="sticky top-0 max-h-dvh overflow-y-auto px-3 py-5">
          <Link
            href="/admin"
            aria-label="SourcingMachines admin overview"
            className="mb-7 ml-1 inline-block"
          >
            <Wordmark />
          </Link>
          <Suspense>
            <AdminNav />
          </Suspense>
        </div>
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="border-b border-line bg-white">
          <div className="flex min-h-16 items-center gap-x-5 px-5 sm:px-8">
            <Suspense>
              <AdminMenu />
            </Suspense>
            <Link href="/" className={`${linkStyles} max-sm:hidden`}>
              View site
            </Link>
            <div className="ml-auto flex min-w-0 items-center gap-x-5">
              <Suspense>
                <Identity />
              </Suspense>
              <form action={signOut}>
                <button
                  type="submit"
                  className="min-h-11 font-semibold whitespace-nowrap hover:underline"
                >
                  Sign out
                </button>
              </form>
            </div>
          </div>
        </header>
        <main id="main" tabIndex={-1} className="flex-1 outline-none">
          <div className="mx-auto max-w-[90rem] px-5 py-7 sm:px-8 lg:py-9">
            <Suspense fallback={<p role="status">Loading</p>}>
              {children}
            </Suspense>
          </div>
        </main>
      </div>
    </div>
  );
}

async function Identity() {
  await connection();
  // The page itself explains an outage.
  const session = await getSession().catch(() => null);
  if (!session?.user) return null;
  return (
    <p className="min-w-0 truncate text-ink-soft">
      <span className="max-sm:sr-only">Admin: </span>
      {session.user.email}
    </p>
  );
}
