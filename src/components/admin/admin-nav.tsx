"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const groups: {
  label?: string;
  links: { href: string; label: string; icon: string }[];
}[] = [
  {
    links: [
      {
        href: "/admin",
        label: "Overview",
        icon: "M3 3h6v8H3zM11 3h6v5h-6zM11 10h6v7h-6zM3 13h6v4H3z",
      },
      {
        href: "/admin/analytics",
        label: "Analytics",
        icon: "M3 17h14M5 14v-4M10 14V5M15 14V8",
      },
    ],
  },
  {
    label: "Marketplace",
    links: [
      {
        href: "/admin/listings",
        label: "Listings",
        icon: "M3 6l7-3 7 3v8l-7 3-7-3zM3 6l7 3 7-3M10 9v8",
      },
      {
        href: "/admin/suppliers",
        label: "Suppliers",
        icon: "M3 17V8l5 3V8l5 3V3h4v14zM7 14h1M12 14h1",
      },
      {
        href: "/admin/categories",
        label: "Categories",
        icon: "M3 4h14M3 10h14M3 16h14M7 2v4M13 8v4M7 14v4",
      },
      {
        href: "/admin/rfqs",
        label: "Quote requests",
        icon: "M3 4h14v10H9l-4 3v-3H3zM6 8h8M6 11h5",
      },
      {
        href: "/admin/orders",
        label: "Orders",
        icon: "M2 3h3l2 10h9l2-7H6M8 17h.01M15 17h.01",
      },
      {
        href: "/admin/articles",
        label: "Articles",
        icon: "M4 3h12v14H4zM7 7h6M7 10h6M7 13h4",
      },
    ],
  },
  {
    label: "Administration",
    links: [
      {
        href: "/admin/accounts",
        label: "Accounts",
        icon: "M10 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM4 17c0-3.500 2.500-5.500 6-5.500s6 2 6 5.500",
      },
      {
        href: "/admin/audit",
        label: "Audit log",
        icon: "M5 3h10v14H5zM8 7h4M8 10h4M8 13h2",
      },
    ],
  },
];

export function AdminNav({ isSelling }: { isSelling: boolean }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Admin" className="grid gap-6">
      {groups.map(({ label, links }) => (
        <div key={label ?? "main"}>
          {label && <p className="px-3 text-sm text-ink-soft">{label}</p>}
          <ul className="mt-1 grid gap-0.5">
            {links
              .filter(({ href }) => isSelling || href !== "/admin/orders")
              .map(({ href, label: name, icon }) => {
                const isCurrent =
                  href === "/admin"
                    ? pathname === href
                    : pathname.startsWith(href);
                return (
                  <li key={href}>
                    <Link
                      href={href}
                      aria-current={isCurrent ? "page" : undefined}
                      className="flex min-h-11 items-center gap-3 rounded-sm px-3 font-medium text-ink-soft hover:bg-shop hover:text-ink aria-[current=page]:bg-machine/10 aria-[current=page]:font-semibold aria-[current=page]:text-machine"
                    >
                      <svg
                        viewBox="0 0 20 20"
                        aria-hidden="true"
                        className="size-5 shrink-0 fill-none stroke-current"
                        strokeWidth="1.5"
                        strokeLinejoin="round"
                        strokeLinecap="round"
                      >
                        <path d={icon} />
                      </svg>
                      {name}
                    </Link>
                  </li>
                );
              })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
