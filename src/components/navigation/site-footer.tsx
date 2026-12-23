import Link from "next/link";
import { Suspense } from "react";
import { Wordmark } from "@/components/ui/wordmark";
import { getMenuCategories } from "@/features/categories/queries";

const siteLinks = [
  {
    heading: "Buying",
    links: [
      { href: "/machines", label: "Browse all machinery" },
      { href: "/suppliers", label: "Browse suppliers" },
      { href: "/#quote-requests", label: "How quote requests work" },
    ],
  },
  {
    heading: "Selling",
    links: [
      { href: "/supplier/onboarding", label: "Sell machinery" },
      { href: "/#selling", label: "How approval works" },
    ],
  },
  {
    heading: "SourcingMachines",
    links: [
      { href: "/insights", label: "Insights" },
      { href: "/about", label: "About" },
      { href: "/contact", label: "Contact" },
      { href: "/auth/sign-in", label: "Sign in" },
      { href: "/privacy", label: "Privacy" },
      { href: "/terms", label: "Terms" },
    ],
  },
];

const linkStyles =
  "inline-block py-1.5 text-machine-soft hover:text-white hover:underline";

async function CategoryLinks() {
  const categories = await getMenuCategories();
  return categories.map(({ slug, name }) => (
    <li key={slug} className="break-inside-avoid">
      <Link href={`/categories/${slug}`} className={linkStyles}>
        {name}
      </Link>
    </li>
  ));
}

export function SiteFooter() {
  return (
    <footer data-surface="machine" className="bg-machine-deep text-white">
      <nav
        aria-label="Footer"
        className="page-width grid grid-cols-2 gap-x-8 gap-y-10 py-14 lg:grid-cols-[2fr_1fr_1fr_1fr] lg:py-16"
      >
        <div className="col-span-2 lg:col-span-1">
          <h2 className="text-base font-semibold">Machine categories</h2>
          <ul className="mt-3 sm:columns-2 sm:gap-8">
            <Suspense>
              <CategoryLinks />
            </Suspense>
          </ul>
        </div>

        {siteLinks.map(({ heading, links }) => (
          <div key={heading}>
            <h2 className="text-base font-semibold">{heading}</h2>
            <ul className="mt-3">
              {links.map(({ href, label }) => (
                <li key={href}>
                  <Link href={href} className={linkStyles}>
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      <div className="border-t border-machine-line/60">
        <div className="page-width flex flex-wrap items-center justify-between gap-x-12 gap-y-5 py-7">
          <Link href="/" aria-label="SourcingMachines home">
            <Wordmark />
          </Link>
          <p className="max-w-[60ch] text-sm leading-relaxed text-machine-soft">
            SourcingMachines does not take payments or arrange shipping. Buyers
            and suppliers agree those terms directly.
          </p>
        </div>
      </div>
    </footer>
  );
}
