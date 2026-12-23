import { cache } from "react";
import { getAllCategories } from "@/features/categories/queries";
import { allRows } from "@/lib/supabase/all-rows";
import { createPublicClient } from "@/lib/supabase/public";
import { type ArticleBody, articleBodySchema } from "@/lib/utils/article-body";

export const ARTICLES_PER_PAGE = 12;

export type ArticleSummary = {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  cover: { src: string; alt: string } | null;
  publishedAt: string | null;
};

export type Article = ArticleSummary & {
  body: ArticleBody;
  byline: string | null;
  updatedAt: string;
  seoTitle: string | null;
  seoDescription: string | null;
  supplier: { slug: string; name: string } | null;
  categories: { slug: string; name: string }[];
};

type SummaryRow = {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  cover_path: string | null;
  cover_alt: string | null;
  published_at: string | null;
};

const summaryFields =
  "id, slug, title, excerpt, cover_path, cover_alt, published_at";

const toSummary = (row: SummaryRow): ArticleSummary => ({
  id: row.id,
  slug: row.slug,
  title: row.title,
  excerpt: row.excerpt,
  cover: row.cover_path
    ? { src: `/article-images/${row.cover_path}`, alt: row.cover_alt ?? "" }
    : null,
  publishedAt: row.published_at,
});

// Stored text is checked again, so a damaged article shows less instead of breaking.
export const readBody = (value: unknown): ArticleBody =>
  articleBodySchema.safeParse(value).data ?? [];

export async function getArticles({
  page = 1,
  limit = ARTICLES_PER_PAGE,
  supplierId,
}: { page?: number; limit?: number; supplierId?: string } = {}): Promise<{
  articles: ArticleSummary[];
  page: number;
  pageCount: number;
}> {
  const supabase = await createPublicClient();
  const from = (page - 1) * limit;
  let query = supabase
    .from("articles")
    .select(summaryFields, { count: "exact" })
    .eq("status", "published")
    .order("published_at", { ascending: false })
    .order("id")
    .range(from, from + limit - 1);
  if (supplierId) query = query.eq("organization_id", supplierId);
  const { data, error, count } = await query;
  // Past the last page: show the first one instead of an error.
  if (error?.code === "PGRST103" && page > 1)
    return getArticles({ limit, supplierId });
  if (error) throw error;
  return {
    articles: data.map(toSummary),
    page,
    pageCount: Math.max(1, Math.ceil((count ?? 0) / limit)),
  };
}

// Articles about a category or one of its subcategories.
export async function getCategoryArticles(
  categoryId: string,
  limit = 3,
): Promise<ArticleSummary[]> {
  const [supabase, categories] = await Promise.all([
    createPublicClient(),
    getAllCategories(),
  ]);
  const { data, error } = await supabase
    .from("articles")
    .select(`${summaryFields}, article_categories!inner(category_id)`)
    .eq("status", "published")
    .in(
      "article_categories.category_id",
      categories
        .filter(({ id, parentId }) => [id, parentId].includes(categoryId))
        .map(({ id }) => id),
    )
    .order("published_at", { ascending: false })
    .order("id")
    .limit(limit);
  if (error) throw error;
  return data.map(toSummary);
}

export const getArticleBySlug = cache(
  async (slug: string): Promise<Article | undefined> => {
    const supabase = await createPublicClient();
    const { data, error } = await supabase
      .from("articles")
      .select(
        `${summaryFields}, body, byline, updated_at, seo_title, seo_description,
        organizations(slug, name), article_categories(categories(slug, name))`,
      )
      .eq("slug", slug)
      .eq("status", "published")
      .maybeSingle();
    if (error) throw error;
    if (!data) return undefined;
    return {
      ...toSummary(data),
      body: readBody(data.body),
      byline: data.byline,
      updatedAt: data.updated_at,
      seoTitle: data.seo_title,
      seoDescription: data.seo_description,
      supplier: data.organizations,
      // A category that is switched off comes back empty.
      categories: data.article_categories.flatMap(
        ({ categories: category }) => category ?? [],
      ),
    };
  },
);

export async function getSitemapArticles() {
  const supabase = await createPublicClient();
  return allRows((from, to) =>
    supabase
      .from("articles")
      .select("slug, updated_at")
      .eq("status", "published")
      .order("id")
      .range(from, to),
  );
}
