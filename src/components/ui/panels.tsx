import Link from "next/link";
import { buttonStyles } from "@/components/ui/button-styles";

export function PageHeading({
  title,
  parent,
  badge,
  children,
}: {
  title: string;
  badge?: React.ReactNode;
  parent?: { href: string; label: string };
  children?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {parent && (
          <nav aria-label="Breadcrumb" className="mb-1 text-ink-soft">
            <Link href={parent.href} className={linkStyles}>
              {parent.label}
            </Link>{" "}
            <span aria-hidden="true">/</span>
          </nav>
        )}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h1 className="min-w-0 text-3xl font-bold tracking-tight break-words">
            {title}
          </h1>
          {badge}
        </div>
      </div>
      {children}
    </div>
  );
}

export function Panel({
  title,
  intro,
  children,
}: {
  title: string;
  intro?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="min-w-0 rounded-plate border border-line bg-white p-5 sm:p-6">
      <h2 className="text-xl font-bold">{title}</h2>
      {intro && <p className="mt-1 max-w-[65ch] text-ink-soft">{intro}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

const tones: Record<string, string> = {
  approved: "bg-green-100 text-green-900",
  published: "bg-green-100 text-green-900",
  replied: "bg-green-100 text-green-900",
  delivered: "bg-green-100 text-green-900",
  shipped: "bg-green-100 text-green-900",
  paid: "bg-amber-100 text-amber-950",
  preparing: "bg-amber-100 text-amber-950",
  submitted: "bg-amber-100 text-amber-950",
  pending: "bg-amber-100 text-amber-950",
  changes_requested: "bg-amber-100 text-amber-950",
  open: "bg-amber-100 text-amber-950",
  suspended: "bg-red-100 text-red-900",
  rejected: "bg-red-100 text-red-900",
};

// Only companies are "pending".
export const statusLabel = (value: string) =>
  value === "pending" ? "pending review" : value.replaceAll("_", " ");

export function Status({ value }: { value: string }) {
  return (
    <span
      className={`inline-block rounded-full px-2.5 py-0.5 text-sm font-semibold whitespace-nowrap first-letter:uppercase ${tones[value] ?? "bg-line text-ink"}`}
    >
      {statusLabel(value)}
    </span>
  );
}

// Tables scroll sideways inside their own box on small screens.
export function Table({
  label,
  columns,
  children,
  isEmpty,
  emptyText,
}: {
  label: string;
  columns: string[];
  children: React.ReactNode;
  isEmpty: boolean;
  emptyText: string;
}) {
  if (isEmpty)
    return (
      <p className="rounded-plate border border-line bg-white p-6 text-ink-soft">
        {emptyText}
      </p>
    );
  return (
    <div
      role="region"
      aria-label={label}
      tabIndex={0}
      className="overflow-x-auto rounded-plate border border-line bg-white"
    >
      <table className="w-full min-w-[40rem] text-left [&_td]:px-4 [&_td]:py-3 [&_td]:align-top [&_th]:px-4 [&_th]:py-3">
        <thead className="border-b border-line bg-drawing text-sm">
          <tr>
            {columns.map((column) => (
              <th key={column} scope="col">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">{children}</tbody>
      </table>
    </div>
  );
}

export const PAGE_SIZE = 50;

export function pageFrom(value: unknown): number {
  const page = Number(value);
  return Number.isInteger(page) && page > 0 && page < 10000 ? page : 1;
}

export function Pager({
  page,
  total,
  path,
  params = {},
}: {
  page: number;
  total: number;
  path: string;
  params?: Record<string, string>;
}) {
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const href = (target: number) =>
    `${path}?${new URLSearchParams({ ...params, page: String(target) })}`;
  return (
    <nav aria-label="Pages" className="mt-4 flex items-center gap-4">
      <p className="text-ink-soft">
        {total} in total, page {page} of {pages}
      </p>
      {page > 1 && (
        <Link href={href(page - 1)} className={buttonStyles("outline")}>
          Previous
        </Link>
      )}
      {page < pages && (
        <Link href={href(page + 1)} className={buttonStyles("outline")}>
          Next
        </Link>
      )}
    </nav>
  );
}

export const linkStyles =
  "font-semibold underline decoration-line underline-offset-2 hover:decoration-ink";

export function formatDay(value: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(new Date(value));
}

export function formatDate(value: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  }).format(new Date(value));
}
