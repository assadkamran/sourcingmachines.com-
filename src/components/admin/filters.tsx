import Link from "next/link";
import { buttonStyles } from "@/components/ui/button-styles";
import { linkStyles } from "@/components/ui/panels";

type Params = Record<string, string | string[] | undefined>;

// Address parameters can hold anything, so take one short text.
export const textParam = (value: Params[string]): string =>
  typeof value === "string" ? value.trim().slice(0, 100) : "";

export const activeFilters = (
  filters: Record<string, string | undefined>,
): Record<string, string> =>
  Object.fromEntries(
    Object.entries(filters).filter((entry): entry is [string, string] =>
      Boolean(entry[1]),
    ),
  );

// "contains" for the API's or() filter: typed wildcards and quotes are plain text.
export function contains(columns: string[], text: string): string {
  const pattern = `%${text.replace(/[\\%_*]/g, "\\$&")}%`;
  const quoted = pattern.replace(/[\\"]/g, "\\$&");
  return columns.map((column) => `${column}.ilike."${quoted}"`).join(",");
}

export function Filters({
  path,
  isActive,
  children,
}: {
  path: string;
  isActive: boolean;
  children: React.ReactNode;
}) {
  return (
    <form
      role="search"
      action={path}
      className="mb-5 grid items-end gap-4 rounded-plate border border-line bg-white p-4 sm:grid-cols-[repeat(auto-fit,minmax(11rem,1fr))]"
    >
      {children}
      <div className="flex items-center gap-4">
        <button type="submit" className={buttonStyles("outline")}>
          Filter
        </button>
        {isActive && (
          <Link href={path} className={linkStyles}>
            Clear
          </Link>
        )}
      </div>
    </form>
  );
}
