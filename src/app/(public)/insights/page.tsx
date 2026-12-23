import type { Metadata } from "next";
import { ArticleList } from "@/components/articles/article-list";
import { Pagination } from "@/components/listings/pagination";
import { Breadcrumbs } from "@/components/navigation/breadcrumbs";
import { getArticles } from "@/features/articles/queries";
import { isRefined, pageMetadata } from "@/lib/seo";
import { pageNumber } from "@/lib/validation/machine-search";

const intro =
  "Sourcing guides, company news and updates about industrial machinery from China.";

export async function generateMetadata({
  searchParams,
}: PageProps<"/insights">): Promise<Metadata> {
  const [params, { articles }] = await Promise.all([
    searchParams,
    getArticles(),
  ]);
  return pageMetadata({
    title: "Insights",
    description: intro,
    path: "/insights",
    // An empty page has nothing to find.
    index: articles.length > 0 && !isRefined(Object.keys(params)),
  });
}

export const instant = false;

export default async function InsightsPage({
  searchParams,
}: PageProps<"/insights">) {
  const page = pageNumber.parse((await searchParams).page);
  const results = await getArticles({ page });
  return (
    <div className="page-width py-8 lg:py-12">
      <Breadcrumbs items={[{ name: "Insights", path: "/insights" }]} />
      <h1 className="mt-4 text-3xl font-bold tracking-tight sm:text-4xl">
        Insights
      </h1>
      <p className="mt-3 mb-10 max-w-[60ch] text-lg text-ink-soft">{intro}</p>
      {results.articles.length === 0 ? (
        <p>No articles have been published yet.</p>
      ) : (
        <ArticleList articles={results.articles} level="h2" />
      )}
      <Pagination
        page={results.page}
        pageCount={results.pageCount}
        path="/insights"
      />
    </div>
  );
}
