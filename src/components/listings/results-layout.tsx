import Link from "next/link";
import { Suspense } from "react";
import { getMenuCategories } from "@/features/categories/queries";

type ResultsLayoutProps = {
  children: React.ReactNode;
  activeCategorySlug?: string;
};

export function ResultsLayout({
  children,
  activeCategorySlug,
}: ResultsLayoutProps) {
  return (
    <div className="page-width grid gap-10 py-10 lg:grid-cols-[15rem_1fr] lg:py-12">
      <nav aria-label="Browse categories" className="max-lg:hidden">
        <h2 className="font-semibold">Categories</h2>
        <Suspense>
          <CategoryLinks activeCategorySlug={activeCategorySlug} />
        </Suspense>
      </nav>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

async function CategoryLinks({
  activeCategorySlug,
}: Pick<ResultsLayoutProps, "activeCategorySlug">) {
  const categories = await getMenuCategories();
  const links = [
    { href: "/machines", label: "All machinery", isActive: false },
    ...categories.map(({ slug, name }) => ({
      href: `/categories/${slug}`,
      label: name,
      isActive: slug === activeCategorySlug,
    })),
  ];

  return (
    <ul className="mt-3 border-l border-line">
      {links.map(({ href, label, isActive }) => (
        <li key={href}>
          <Link
            href={href}
            aria-current={isActive ? "page" : undefined}
            className="-ml-px block border-l-3 border-transparent py-2 pl-4 text-ink-soft hover:text-ink hover:underline aria-[current=page]:border-machine aria-[current=page]:font-semibold aria-[current=page]:text-ink"
          >
            {label}
          </Link>
        </li>
      ))}
    </ul>
  );
}
