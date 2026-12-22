"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

type CategoryNavProps = {
  categories: { slug: string; shortName: string }[];
};

export function CategoryNav({ categories }: CategoryNavProps) {
  const pathname = usePathname();

  return (
    <nav aria-label="Machine categories" className="hidden xl:block">
      <ul className="page-width flex justify-between gap-x-4 overflow-x-auto">
        {categories.map(({ slug, shortName }) => {
          const href = `/categories/${slug}`;
          return (
            <li key={slug}>
              <Link
                href={href}
                aria-current={pathname === href ? "page" : undefined}
                className="block border-b-3 whitespace-nowrap border-transparent py-3 text-sm font-medium text-ink-soft hover:text-ink aria-[current=page]:border-machine aria-[current=page]:text-ink"
              >
                {shortName}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
