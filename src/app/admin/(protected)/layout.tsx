import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { AdminMenu } from "@/components/admin/admin-menu";
import { AdminNav } from "@/components/admin/admin-nav";
import { linkStyles } from "@/components/ui/panels";
import { Wordmark } from "@/components/ui/wordmark";
import { signOut } from "@/features/accounts/actions";
import { isSelling } from "@/lib/payments/provider";
import { getSession } from "@/lib/auth/session";

// Shows only the person's own address. Each page calls requireAdmin() before it
// reads anything.
export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div className="admin flex flex-1 bg-shop">
      <a
        href="#main"
        className="sr-only z-20 rounded-sm bg-signal px-4 py-3 font-semibold text-ink focus:not-sr-only focus:absolute focus:top-2 focus:left-2"
      >
        Skip to main content
      </a>
      <aside
        aria-label="Sidebar"
        className="w-64 shrink-0 border-r border-line bg-white max-lg:hidden"
      >
        <div className="sticky top-0 max-h-dvh overflow-y-auto px-3 py-5">
          <Link
            href="/admin"
            aria-label="SourcingMachines admin overview"
            className="mb-6 ml-2 inline-block [&>span]:text-[1.1rem]"
          >
            <Wordmark />
          </Link>
          <Suspense>
            <Navigation of={AdminNav} />
          </Suspense>
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="border-b border-line bg-white">
          <div className="flex min-h-14 items-center gap-x-5 px-5 sm:px-8">
            <Suspense>
              <Navigation of={AdminMenu} />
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
          <div className="mx-auto max-w-[84rem] px-5 py-6 sm:px-8">
            <Suspense fallback={<p role="status">Loading</p>}>
              {children}
            </Suspense>
          </div>
        </main>
      </div>
    </div>
  );
}

// The setting is read when someone asks for the page, not when the site is built.
async function Navigation({
  of: Menu,
}: {
  of: React.ComponentType<{ isSelling: boolean }>;
}) {
  await connection();
  return <Menu isSelling={isSelling()} />;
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
