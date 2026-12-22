import Link from "next/link";
import { Suspense } from "react";
import { Wordmark } from "@/components/ui/wordmark";
import { signOut } from "@/features/accounts/actions";

const links = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/listings", label: "Listings" },
  { href: "/admin/suppliers", label: "Suppliers" },
  { href: "/admin/categories", label: "Categories" },
  { href: "/admin/rfqs", label: "Quote requests" },
  { href: "/admin/audit", label: "Audit log" },
];

// No data here. Each page calls requireAdmin() before it reads anything.
export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <>
      <a
        href="#main"
        className="sr-only z-10 rounded-sm bg-signal px-4 py-3 font-semibold text-ink focus:not-sr-only focus:absolute focus:top-2 focus:left-2"
      >
        Skip to main content
      </a>
      <header data-surface="machine" className="bg-machine-deep text-white">
        <div className="page-width flex flex-wrap items-center gap-x-8 gap-y-2 py-3">
          <Link href="/admin" aria-label="SourcingMachines admin overview">
            <Wordmark />
          </Link>
          <nav aria-label="Admin" className="flex flex-1 flex-wrap gap-x-5">
            {links.map(({ href, label }) => (
              <Link
                key={href}
                href={href}
                className="inline-flex min-h-11 items-center font-medium text-machine-soft hover:text-white hover:underline"
              >
                {label}
              </Link>
            ))}
          </nav>
          <form action={signOut}>
            <button
              type="submit"
              className="min-h-11 font-semibold hover:underline"
            >
              Sign out
            </button>
          </form>
        </div>
      </header>
      <main id="main" tabIndex={-1} className="flex-1 bg-shop outline-none">
        <div className="page-width py-8 lg:py-10">
          <Suspense fallback={<p role="status">Loading</p>}>
            {children}
          </Suspense>
        </div>
      </main>
    </>
  );
}
