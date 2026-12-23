import type { Metadata } from "next";

// The one public address. The preview and local copies name it too, so search
// engines never treat a copy as a separate site.
export const siteUrl = "https://sourcingmachines.com";
export const siteName = "SourcingMachines";

const shareImage = {
  url: "/images/site/share.jpg",
  width: 1200,
  height: 630,
  alt: "A row of machining centers in a daylit factory hall",
};

export const absoluteUrl = (path: string) => new URL(path, siteUrl).toString();

type PageMetadata = {
  title: string;
  description: string;
  path: string;
  // Set by an administrator for search engines. Shared links show the real title.
  search?: { title: string | null; description: string | null };
  image?: { src: string; alt: string };
  // Demo records and filtered results may be opened, but not listed by search engines.
  index?: boolean;
  // The title is complete, without the site name added.
  isFullTitle?: boolean;
};

export function pageMetadata({
  title,
  description,
  path,
  search,
  image,
  index = true,
  isFullTitle = false,
}: PageMetadata): Metadata {
  const text = summarize(description);
  return {
    title: isFullTitle ? { absolute: title } : (search?.title ?? title),
    description: search?.description ?? text,
    // A canonical link on a page that must not be indexed sends mixed signals.
    ...(index
      ? { alternates: { canonical: path } }
      : { robots: { index: false, follow: true } }),
    openGraph: {
      type: "website",
      siteName,
      locale: "en",
      title,
      description: text,
      url: path,
      images: [image ? { url: image.src, alt: image.alt } : shareImage],
    },
    twitter: { card: "summary_large_image" },
  };
}

// One line that ends at a whole word.
export function summarize(text: string, limit = 160): string {
  const line = text.replace(/\s+/g, " ").trim();
  if (line.length <= limit) return line;
  const cut = line.slice(0, limit - 1);
  return `${cut.slice(0, cut.lastIndexOf(" ")).replace(/[,;:.]$/, "") || cut}…`;
}

const refinements = [
  "q",
  "category",
  "condition",
  "manufacturer",
  "location",
  "price",
  "page",
];

// Searches, filters and later result pages can be combined without end. They stay
// out of search engines; the sitemap lists every machine instead.
export function isRefined(names: Iterable<string>): boolean {
  return [...names].some((name) => refinements.includes(name));
}
