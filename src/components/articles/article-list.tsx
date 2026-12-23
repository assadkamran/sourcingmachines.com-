import Link from "next/link";
import { ListingPicture } from "@/components/listings/listing-picture";
import type { ArticleSummary } from "@/features/articles/queries";

const day = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "long",
  timeZone: "UTC",
});

export const ArticleDate = ({ value }: { value: string }) => (
  <time dateTime={value}>{day.format(new Date(value))}</time>
);

export function ArticleList({
  articles,
  level: Heading = "h3",
}: {
  articles: ArticleSummary[];
  level?: "h2" | "h3";
}) {
  return (
    <ul className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
      {articles.map((article) => (
        <li key={article.id} className="min-w-0">
          {article.cover && (
            <div className="relative mb-4 aspect-[3/2] overflow-hidden rounded-plate bg-drawing">
              <ListingPicture
                image={article.cover}
                sizes="(width >= 64rem) 33vw, (width >= 40rem) 50vw, 100vw"
              />
            </div>
          )}
          <Heading className="text-xl leading-snug font-bold break-words">
            <Link
              href={`/insights/${article.slug}`}
              className="hover:underline"
            >
              {article.title}
            </Link>
          </Heading>
          {article.publishedAt && (
            <p className="mt-1 text-ink-soft">
              <ArticleDate value={article.publishedAt} />
            </p>
          )}
          <p className="mt-2 leading-relaxed break-words">{article.excerpt}</p>
        </li>
      ))}
    </ul>
  );
}

// On other pages. Nothing at all when there are no articles.
export function ArticleSection({
  title,
  articles,
}: {
  title: string;
  articles: ArticleSummary[];
}) {
  if (articles.length === 0) return null;
  return (
    <section className="border-t border-line">
      <div className="page-width py-12 lg:py-16">
        <div className="mb-6 flex flex-wrap items-baseline justify-between gap-4">
          <h2 className="text-2xl font-bold tracking-tight">{title}</h2>
          <Link
            href="/insights"
            className="font-semibold underline decoration-line underline-offset-2 hover:decoration-ink"
          >
            All articles
          </Link>
        </div>
        <ArticleList articles={articles} />
      </div>
    </section>
  );
}
