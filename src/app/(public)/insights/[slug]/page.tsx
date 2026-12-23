import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArticleView } from "@/components/articles/article-view";
import { Breadcrumbs } from "@/components/navigation/breadcrumbs";
import { JsonLd } from "@/components/seo/json-ld";
import { getArticleBySlug } from "@/features/articles/queries";
import { absoluteUrl, pageMetadata, siteName, siteUrl } from "@/lib/seo";

export async function generateMetadata({
  params,
}: PageProps<"/insights/[slug]">): Promise<Metadata> {
  const article = await getArticleBySlug((await params).slug);
  if (!article) notFound();
  return pageMetadata({
    title: article.title,
    description: article.excerpt,
    search: { title: article.seoTitle, description: article.seoDescription },
    path: `/insights/${article.slug}`,
    image: article.cover ?? undefined,
  });
}

export const instant = false;

export default async function ArticlePage({
  params,
}: PageProps<"/insights/[slug]">) {
  const article = await getArticleBySlug((await params).slug);
  if (!article) notFound();
  const publisher = {
    "@type": "Organization",
    name: siteName,
    url: siteUrl,
  };
  return (
    <>
      <ArticleView
        article={article}
        breadcrumbs={
          <Breadcrumbs
            items={[
              { name: "Insights", path: "/insights" },
              { name: article.title, path: `/insights/${article.slug}` },
            ]}
          />
        }
      />
      <JsonLd
        data={{
          "@type": "Article",
          headline: article.title,
          description: article.excerpt,
          url: absoluteUrl(`/insights/${article.slug}`),
          datePublished: article.publishedAt,
          dateModified: article.updatedAt,
          ...(article.cover && { image: absoluteUrl(article.cover.src) }),
          author: article.byline
            ? { "@type": "Person", name: article.byline }
            : publisher,
          publisher,
        }}
      />
    </>
  );
}
