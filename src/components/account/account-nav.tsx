"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { UnreadCount } from "@/components/notifications/read";

const links = [
  { href: "/buyer/dashboard", label: "Buying", section: "/buyer" },
  { href: "/supplier/dashboard", label: "Selling", section: "/supplier" },
  {
    href: "/account/notifications",
    label: "Notifications",
    section: "/account/notifications",
  },
  { href: "/account", label: "Account", section: "/account" },
];

export function AccountNav() {
  const pathname = usePathname();
  // The first match: notifications are under the account.
  const current = links.find(({ section }) => pathname.startsWith(section));
  return (
    <nav aria-label="Your account">
      <ul className="flex flex-wrap gap-x-6">
        {links.map(({ href, label }) => (
          <li key={href}>
            <Link
              href={href}
              aria-current={current?.href === href ? "page" : undefined}
              className="inline-flex min-h-12 items-center border-b-3 border-transparent font-medium hover:underline aria-[current=page]:border-machine aria-[current=page]:font-semibold"
            >
              {label}
              {label === "Notifications" && <UnreadCount />}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
