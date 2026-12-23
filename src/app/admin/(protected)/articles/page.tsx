import Link from "next/link";
import {
  activeFilters,
  contains,
  Filters,
  searchBox,
  textParam,
} from "@/components/admin/filters";
import { ListCard, statusTabs, Tabs } from "@/components/admin/workspace";
import { TextField } from "@/components/forms/fields";
import { buttonStyles } from "@/components/ui/button-styles";
import {
  formatDay,
  linkStyles,
  PageHeading,
  Pager,
  pageFrom,
  PAGE_SIZE,
  Status,
  Table,
} from "@/components/ui/panels";
import { requireAdmin } from "@/lib/auth/admin";
import { Constants } from "@/types/database";

export const metadata = { title: "Articles" };

const { article_status: statuses } = Constants.public.Enums;

export default async function AdminArticlesPage({
  searchParams,
}: PageProps<"/admin/articles">) {
  const { supabase } = await requireAdmin();
  const params = await searchParams;
  const status = statuses.find((value) => value === params.status);
  const q = textParam(params.q);
  const page = pageFrom(params.page);
  const results = await Promise.all(
    statuses.map((value) =>
      supabase
        .from("articles")
        .select("id", { count: "exact", head: true })
        .eq("status", value),
    ),
  );
  const counts = results.map(({ count, error }) => {
    if (error) throw error;
    return count ?? 0;
  });
  let query = supabase
    .from("articles")
    .select(
      "id, title, status, published_at, updated_at, organizations(name)",
      {
        count: "exact",
      },
    )
    .order("updated_at", { ascending: false })
    .order("id")
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (status) query = query.eq("status", status);
  if (q) query = query.or(contains(["title", "excerpt"], q));
  const { data, error, count } = await query;
  if (error) throw error;
  const filters = activeFilters({ q, status });

  return (
    <>
      <PageHeading title="Articles">
        <Link href="/admin/articles/new" className={buttonStyles("machine")}>
          Add article
        </Link>
      </PageHeading>
      <ListCard>
        <Tabs
          label="Status"
          className="px-4"
          tabs={statusTabs("/admin/articles", statuses, status, counts)}
        />
        <Filters
          path="/admin/articles"
          isActive={Object.keys(filters).length > 0}
        >
          {status && <input type="hidden" name="status" value={status} />}
          <TextField
            name="q"
            label="Title or summary"
            placeholder="Title or summary"
            type="search"
            className={searchBox}
            defaultValue={q}
          />
        </Filters>
        <Table
          label="Articles"
          columns={["Article", "Supplier", "Published", "Updated", "Status"]}
          isEmpty={data.length === 0}
          emptyText={
            counts.every((value) => value === 0)
              ? "No articles yet."
              : "No articles match."
          }
        >
          {data.map((article) => (
            <tr key={article.id}>
              <td>
                <Link
                  href={`/admin/articles/${article.id}`}
                  className={linkStyles}
                >
                  {article.title}
                </Link>
              </td>
              <td>{article.organizations?.name}</td>
              <td className="whitespace-nowrap">
                {article.published_at && formatDay(article.published_at)}
              </td>
              <td className="whitespace-nowrap">
                {formatDay(article.updated_at)}
              </td>
              <td>
                <Status value={article.status} />
              </td>
            </tr>
          ))}
        </Table>
        <Pager
          page={page}
          total={count ?? 0}
          path="/admin/articles"
          params={filters}
        />
      </ListCard>
    </>
  );
}
