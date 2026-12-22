import Link from "next/link";
import { Suspense } from "react";
import { AccountLink } from "@/components/navigation/account-link";
import { CategoryNav } from "@/components/navigation/category-nav";
import { HeaderSearch } from "@/components/navigation/header-search";
import { MobileMenu } from "@/components/navigation/mobile-menu";
import { buttonStyles } from "@/components/ui/button-styles";
import { Wordmark } from "@/components/ui/wordmark";
import { getMenuCategories } from "@/features/categories/queries";

async function MenuCategoryLinks() {
  const categories = await getMenuCategories();
  return categories.map(({ slug, name }) => (
    <li key={slug}>
      <Link
        href={`/categories/${slug}`}
        className="flex min-h-11 items-center font-medium hover:text-machine hover:underline"
      >
        {name}
      </Link>
    </li>
  ));
}

async function HeaderCategories() {
  const categories = await getMenuCategories();
  return (
    <CategoryNav
      categories={categories.map(({ slug, shortName }) => ({
        slug,
        shortName,
      }))}
    />
  );
}

export function SiteHeader() {
  return (
    <header className="border-b border-line bg-white">
      <div className="bg-machine-deep text-sm text-white">
        <p className="page-width py-2">
          <strong className="font-semibold">Preview site.</strong> Listings and
          suppliers marked as demo are fictional.
        </p>
      </div>

      <div className="page-width flex items-center justify-between gap-3 py-3.5 sm:gap-6 lg:gap-10">
        <Link
          href="/"
          aria-label="SourcingMachines home"
          className="rounded-sm"
        >
          <Wordmark />
        </Link>

        <HeaderSearch
          inputId="header-search"
          className="hidden max-w-xl flex-1 md:flex"
        />

        <div className="flex items-center gap-4">
          <div className="flex items-center gap-6 max-lg:hidden">
            <AccountLink className="inline-flex min-h-11 items-center font-semibold hover:underline" />
            <Link
              href="/supplier/onboarding"
              className={buttonStyles("machine")}
            >
              Sell machinery
            </Link>
          </div>
          <MobileMenu
            accountLink={<AccountLink className={buttonStyles("outline")} />}
          >
            <Suspense>
              <MenuCategoryLinks />
            </Suspense>
          </MobileMenu>
        </div>
      </div>

      <div className="border-line xl:border-t">
        <Suspense
          fallback={<div aria-hidden="true" className="hidden h-12 xl:block" />}
        >
          <HeaderCategories />
        </Suspense>
      </div>
    </header>
  );
}
