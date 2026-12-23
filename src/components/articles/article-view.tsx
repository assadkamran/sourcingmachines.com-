import Link from "next/link";
import { ArticleBody } from "@/components/articles/article-body";
import { ArticleDate } from "@/components/articles/article-list";
import { ListingPicture } from "@/components/listings/listing-picture";
import { linkStyles } from "@/components/ui/panels";
import type { Article } from "@/features/articles/queries";
import { siteName } from "@/lib/seo";

// The article itself. The administrator's preview shows the same.
export function ArticleView({
  article,
  breadcrumbs,
}: {
  article: Article;
  breadcrumbs?: React.ReactNode;
}) {
  const { publishedAt, updatedAt } = article;
  const isUpdated =
    publishedAt !== null && updatedAt.slice(0, 10) > publishedAt.slice(0, 10);
  return (
    <article className="page-width py-8 lg:py-12">
      <div className="mx-auto max-w-3xl">
        {breadcrumbs}
        <h1 className="mt-4 text-3xl leading-tight font-bold tracking-tight text-balance break-words sm:text-4xl">
          {article.title}
        </h1>
        <p className="mt-4 text-ink-soft">
          By {article.byline ?? siteName}
          {publishedAt && (
            <>
              , <ArticleDate value={publishedAt} />
            </>
          )}
          {isUpdated && (
            <>
              . Updated <ArticleDate value={updatedAt} />
            </>
          )}
        </p>
        <p className="mt-6 text-xl leading-relaxed break-words">
          {article.excerpt}
        </p>
        {article.cover && (
          <div className="relative mt-8 aspect-[3/2] overflow-hidden rounded-plate bg-drawing">
            <ListingPicture
              image={article.cover}
              sizes="(width >= 48rem) 48rem, 100vw"
              preload
            />
          </div>
        )}
        <div className="mt-8">
          <ArticleBody body={article.body} />
        </div>
        {(article.supplier || article.categories.length > 0) && (
          <footer className="mt-10 grid gap-2 border-t border-line pt-6">
            {article.supplier && (
              <p>
                About the supplier:{" "}
                <Link
                  href={`/suppliers/${article.supplier.slug}`}
                  className={linkStyles}
                >
                  {article.supplier.name}
                </Link>
              </p>
            )}
            {article.categories.length > 0 && (
              <p className="flex flex-wrap gap-x-4 gap-y-1">
                <span>Machinery in this article:</span>
                {article.categories.map(({ slug, name }) => (
                  <Link
                    key={slug}
                    href={`/categories/${slug}`}
                    className={linkStyles}
                  >
                    {name}
                  </Link>
                ))}
              </p>
            )}
          </footer>
        )}
      </div>
    </article>
  );
}
