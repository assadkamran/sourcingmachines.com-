"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  { href: "/buyer/dashboard", label: "Buying", section: "/buyer" },
  { href: "/supplier/dashboard", label: "Selling", section: "/supplier" },
  { href: "/account", label: "Account", section: "/account" },
];

export function AccountNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Your account">
      <ul className="flex gap-x-6">
        {links.map(({ href, label, section }) => (
          <li key={href}>
            <Link
              href={href}
              aria-current={pathname.startsWith(section) ? "page" : undefined}
              className="inline-flex min-h-12 items-center border-b-3 border-transparent font-medium hover:underline aria-[current=page]:border-machine aria-[current=page]:font-semibold"
            >
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
