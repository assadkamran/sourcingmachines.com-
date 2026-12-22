import Link from "next/link";
import { buttonStyles } from "@/components/ui/button-styles";

type PaginationProps = {
  page: number;
  pageCount: number;
  path: string;
  params?: Record<string, string | undefined>;
};

export function Pagination({
  page,
  pageCount,
  path,
  params = {},
}: PaginationProps) {
  if (pageCount <= 1) return null;
  const href = (target: number) => {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(params))
      if (value) query.set(key, value);
    if (target > 1) query.set("page", String(target));
    return query.size ? `${path}?${query}` : path;
  };

  return (
    <nav aria-label="Pages" className="mt-8 flex flex-wrap items-center gap-4">
      {page > 1 && (
        <Link href={href(page - 1)} className={buttonStyles("outline")}>
          Previous
        </Link>
      )}
      <p>
        Page {page} of {pageCount}
      </p>
      {page < pageCount && (
        <Link href={href(page + 1)} className={buttonStyles("outline")}>
          Next
        </Link>
      )}
    </nav>
  );
}
