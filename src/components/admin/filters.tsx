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

// The label is read aloud but not shown, where the box itself says what it is.
export const quietLabel = "[&>label]:sr-only sm:w-44";
export const searchBox = "[&>label]:sr-only col-span-2 sm:min-w-52 sm:flex-1";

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
      className="grid grid-cols-2 items-end gap-3 border-b border-line p-4 sm:flex sm:flex-wrap"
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
