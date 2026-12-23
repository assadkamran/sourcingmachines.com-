import Link from "next/link";
import { JsonLd } from "@/components/seo/json-ld";
import { absoluteUrl } from "@/lib/seo";

type BreadcrumbsProps = {
  // From the top of the site to the current page.
  items: { name: string; path: string }[];
  isOnMachine?: boolean;
};

export function Breadcrumbs({ items, isOnMachine }: BreadcrumbsProps) {
  const trail = [{ name: "Home", path: "/" }, ...items];
  return (
    <nav
      aria-label="Breadcrumb"
      className={isOnMachine ? "text-machine-soft" : "text-ink-soft"}
    >
      <ol className="flex flex-wrap gap-x-2">
        {trail.map(({ name, path }, index) => (
          <li key={path} className="flex min-w-0 gap-x-2 py-1">
            {index > 0 && <span aria-hidden="true">/</span>}
            {index === trail.length - 1 ? (
              <span aria-current="page" className="min-w-0 break-words">
                {name}
              </span>
            ) : (
              <Link
                href={path}
                className={`underline underline-offset-2 ${isOnMachine ? "decoration-machine-line hover:decoration-white" : "decoration-line hover:decoration-ink"}`}
              >
                {name}
              </Link>
            )}
          </li>
        ))}
      </ol>
      <JsonLd
        data={{
          "@type": "BreadcrumbList",
          itemListElement: trail.map(({ name, path }, index) => ({
            "@type": "ListItem",
            position: index + 1,
            name,
            item: absoluteUrl(path),
          })),
        }}
      />
    </nav>
  );
}
