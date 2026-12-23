import Link from "next/link";
import { statusLabel } from "@/components/ui/panels";

type Tab = { href: string; label: string; count?: number; isCurrent: boolean };

export function Tabs({
  label,
  tabs,
  className = "",
}: {
  label: string;
  tabs: Tab[];
  className?: string;
}) {
  return (
    <nav aria-label={label} className={`border-b border-line ${className}`}>
      <ul className="flex gap-x-6 overflow-x-auto">
        {tabs.map(({ href, label: name, count, isCurrent }) => (
          <li key={href}>
            <Link
              href={href}
              aria-current={isCurrent ? "page" : undefined}
              className="inline-flex min-h-11 items-center gap-2 border-b-2 border-transparent whitespace-nowrap text-ink-soft hover:text-ink aria-[current=page]:border-machine aria-[current=page]:font-semibold aria-[current=page]:text-ink"
            >
              {name}
              {count !== undefined && (
                <span className="rounded-full bg-shop px-2 text-sm font-normal text-ink-soft tabular-nums">
                  {count}
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

// One box that holds everything about a list: status tabs, search, rows and pages.
export function ListCard({ children }: { children: React.ReactNode }) {
  return (
    <div className="list-card rounded-plate border border-line bg-white">
      {children}
    </div>
  );
}

// The work on the left, the state and history always on the right.
export function RecordLayout({
  children,
  aside,
}: {
  children: React.ReactNode;
  aside: React.ReactNode;
}) {
  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="grid min-w-0 gap-5">{children}</div>
      <div className="grid min-w-0 gap-5">{aside}</div>
    </div>
  );
}

const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

// The counts are of all records, so a tab starts without the other filters.
export function statusTabs<Value extends string>(
  path: string,
  statuses: readonly Value[],
  current: Value | undefined,
  counts: number[],
): Tab[] {
  return [
    {
      href: path,
      label: "All",
      count: counts.reduce((sum, count) => sum + count, 0),
      isCurrent: !current,
    },
    ...statuses.map((status, index) => ({
      href: `${path}?status=${status}`,
      label: sentence(statusLabel(status)),
      count: counts[index],
      isCurrent: status === current,
    })),
  ];
}
