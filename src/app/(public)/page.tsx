import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { ArticleSection } from "@/components/articles/article-list";
import { getArticles } from "@/features/articles/queries";
import { CategoryCard } from "@/components/listings/category-card";
import { ListingCard } from "@/components/listings/listing-card";
import {
  MachineSearch,
  MachineSearchSkeleton,
} from "@/components/listings/machine-search";
import { QuoteRequestPlate } from "@/components/listings/quote-request-plate";
import { JsonLd } from "@/components/seo/json-ld";
import { buttonStyles } from "@/components/ui/button-styles";
import { getCategories } from "@/features/categories/queries";
import { getLatestListings } from "@/features/listings/queries";
import { absoluteUrl, pageMetadata, siteName, siteUrl } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "SourcingMachines: industrial machinery from China",
  isFullTitle: true,
  description:
    "Find industrial machinery from suppliers in China, compare condition, location and specifications, and request a quote from the supplier.",
  path: "/",
});

const exampleSearches = ["CNC lathe", "Reflow oven", "Excavator", "Generator"];

const quoteSteps = [
  {
    heading: "Find a machine",
    body: "Search or browse by category, then check the condition, location and specifications the supplier has given.",
  },
  {
    heading: "Send your request",
    body: "Say how many you need, where it is going and when. You get a reference number, and the request goes to that listing's supplier.",
  },
  {
    heading: "Read the supplier's reply",
    body: "The supplier asks a follow-up question or sends a quote with a price, currency, validity date and lead time.",
  },
  {
    heading: "Decide what happens next",
    body: "Keep negotiating, close the request or cancel it. Only you, the supplier and an authorized administrator can see the conversation.",
  },
];

const approvalTracks = [
  {
    heading: "Your company",
    steps: [
      {
        name: "Submit a profile",
        detail: "Tell us who you are, where you are based and what you supply.",
      },
      {
        name: "Administrator review",
        detail: "We approve the profile, or reject it and give the reason.",
      },
      {
        name: "Approved",
        detail: "Your public profile appears and you can create listings.",
      },
    ],
  },
  {
    heading: "Each listing",
    steps: [
      {
        name: "Write a draft",
        detail: "Add the condition, location, specifications and pictures.",
      },
      {
        name: "Administrator review",
        detail: "We approve the listing, or reject it and give the reason.",
      },
      {
        name: "Published",
        detail: "Buyers can find the machine and send you quote requests.",
      },
    ],
  },
];

const sectionHeading =
  "text-3xl leading-tight font-bold tracking-tight text-balance sm:text-4xl";

async function CategoryGrid() {
  const categories = await getCategories();
  return (
    <ul className="mt-8 grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-4">
      {categories.map((category, index) => (
        <li key={category.slug} className={index < 2 ? "col-span-2" : ""}>
          <CategoryCard category={category} isLarge={index < 2} />
        </li>
      ))}
    </ul>
  );
}

async function LatestListings() {
  const listings = await getLatestListings();
  if (listings.length === 0)
    return <p className="mt-8 text-lg">No machinery has been published yet.</p>;
  return (
    <>
      {listings.some(({ isDemo }) => isDemo) && (
        <p className="mt-3 max-w-[60ch] text-lg leading-relaxed text-ink-soft">
          Listings marked as demo are fictional and show how real ones will
          look. Their pictures are drawings, not photos of machines for sale.
        </p>
      )}
      <ul className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {listings.map((listing) => (
          <li key={listing.slug}>
            <ListingCard listing={listing} />
          </li>
        ))}
      </ul>
    </>
  );
}

function SectionLoading({ children }: { children: string }) {
  return (
    <p role="status" className="mt-8 min-h-[40rem] text-ink-soft">
      {children}
    </p>
  );
}

async function LatestArticles() {
  const { articles } = await getArticles({ limit: 3 });
  return <ArticleSection title="Insights" articles={articles} />;
}

export default function Home() {
  return (
    <>
      <JsonLd
        data={{
          "@graph": [
            {
              "@type": "Organization",
              "@id": `${siteUrl}/#organization`,
              name: siteName,
              url: absoluteUrl("/"),
              logo: absoluteUrl("/icon.svg"),
            },
            {
              "@type": "WebSite",
              "@id": `${siteUrl}/#website`,
              name: siteName,
              url: absoluteUrl("/"),
              inLanguage: "en",
              publisher: { "@id": `${siteUrl}/#organization` },
            },
          ],
        }}
      />
      <section aria-labelledby="hero-heading" className="relative bg-shop">
        <div className="relative h-52 sm:h-72 lg:absolute lg:inset-y-0 lg:right-0 lg:h-auto lg:w-[58%]">
          <Image
            src="/images/site/machine-hall.webp"
            alt="A row of machining centers in a daylit factory hall"
            fill
            preload
            fetchPriority="high"
            sizes="(width >= 64rem) 58vw, 100vw"
            className="object-cover object-right"
          />
        </div>

        <div className="relative page-width lg:py-16">
          <div
            data-surface="machine"
            className="-mx-5 plate px-7 py-10 max-lg:rounded-none sm:-mx-8 sm:px-12 sm:py-12 lg:mx-0 lg:max-w-[46rem]"
          >
            <h1
              id="hero-heading"
              className="max-w-[20ch] text-4xl leading-[1.05] font-bold tracking-tight text-balance sm:text-5xl lg:text-[3.5rem]"
            >
              Source industrial machinery from China
            </h1>
            <p className="mt-5 max-w-[54ch] text-lg leading-relaxed text-machine-soft">
              Search by machine type and compare the details that matter. Then
              ask the supplier for a quote.
            </p>

            <div className="mt-8">
              <Suspense fallback={<MachineSearchSkeleton />}>
                <MachineSearch />
              </Suspense>
            </div>

            <p className="mt-4 flex flex-wrap gap-x-4 text-machine-soft">
              <span className="py-1">Try:</span>
              {exampleSearches.map((term) => (
                <Link
                  key={term}
                  href={`/machines?q=${encodeURIComponent(term)}`}
                  className="py-1 text-white underline decoration-machine-line underline-offset-4 hover:decoration-white"
                >
                  {term}
                </Link>
              ))}
            </p>

            <div className="mt-8 grid gap-3 border-t border-machine-line pt-7 sm:grid-cols-2">
              <Link href="/machines" className={buttonStyles("onMachine")}>
                Browse all machinery
              </Link>
              <Link
                href="/supplier/onboarding"
                className={buttonStyles("onMachine")}
              >
                Sell your machinery
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section
        aria-labelledby="categories-heading"
        className="page-width py-16 lg:py-24"
      >
        <h2 id="categories-heading" className={sectionHeading}>
          Browse by category
        </h2>
        <Suspense
          fallback={<SectionLoading>Loading categories</SectionLoading>}
        >
          <CategoryGrid />
        </Suspense>
      </section>

      <section aria-labelledby="featured-heading" className="bg-shop">
        <div className="page-width py-16 lg:py-24">
          <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-5">
            <h2 id="featured-heading" className={sectionHeading}>
              Latest machinery
            </h2>
            <Link href="/machines" className={buttonStyles("outline")}>
              View all machinery
            </Link>
          </div>

          <Suspense
            fallback={<SectionLoading>Loading machinery</SectionLoading>}
          >
            <LatestListings />
          </Suspense>
        </div>
      </section>

      <section
        id="quote-requests"
        aria-labelledby="quote-requests-heading"
        className="page-width grid gap-12 py-16 lg:grid-cols-[1.2fr_1fr] lg:items-start lg:gap-20 lg:py-24"
      >
        <div>
          <h2 id="quote-requests-heading" className={sectionHeading}>
            How a quote request works
          </h2>
          <ol className="mt-8 divide-y divide-line border-t border-line">
            {quoteSteps.map(({ heading, body }, index) => (
              <li key={heading} className="grid grid-cols-[3rem_1fr] py-6">
                <span
                  aria-hidden="true"
                  className="text-3xl leading-none font-bold text-machine tabular-nums"
                >
                  {index + 1}
                </span>
                <div>
                  <h3 className="text-xl leading-tight font-bold">{heading}</h3>
                  <p className="mt-2 max-w-[56ch] leading-relaxed text-ink-soft">
                    {body}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </div>
        <QuoteRequestPlate showReply />
      </section>

      <section
        id="selling"
        aria-labelledby="selling-heading"
        className="bg-shop"
      >
        <div className="page-width py-16 lg:py-24">
          <div className="grid gap-10 lg:grid-cols-[1fr_1.35fr] lg:items-center lg:gap-20">
            <div>
              <h2 id="selling-heading" className={sectionHeading}>
                How selling will work
              </h2>
              <p className="mt-4 max-w-[56ch] text-lg leading-relaxed text-ink-soft">
                An administrator will review every supplier and every listing
                before buyers see them. Approval means the submission was
                reviewed. It does not certify the supplier or the machine.
              </p>
              <Link
                href="/supplier/onboarding"
                className={buttonStyles("machine", "mt-7")}
              >
                Sell machinery
              </Link>
            </div>
            <div className="relative aspect-[4/3] overflow-hidden rounded-plate sm:aspect-[2/1]">
              <Image
                src="/images/site/dispatch-bay.webp"
                alt="A wrapped machine strapped to a timber skid in a dispatch bay"
                fill
                sizes="(width >= 64rem) 660px, 100vw"
                className="object-cover object-[50%_70%]"
              />
            </div>
          </div>

          <div className="mt-14 grid gap-14">
            {approvalTracks.map(({ heading, steps }) => (
              <div
                key={heading}
                className="grid gap-6 lg:grid-cols-[12rem_1fr] lg:gap-10"
              >
                <h3 className="text-2xl leading-tight font-bold">{heading}</h3>
                <ol className="grid md:grid-cols-3">
                  {steps.map(({ name, detail }, index) => {
                    const isLast = index === steps.length - 1;
                    return (
                      <li
                        key={name}
                        className={`relative pb-8 pl-8 last:pb-0 md:pt-9 md:pr-8 md:pb-0 md:pl-0 ${isLast ? "" : "before:absolute before:top-2.5 before:left-2.5 before:h-full before:w-0.5 before:bg-machine md:before:h-0.5 md:before:w-full"}`}
                      >
                        <span
                          aria-hidden="true"
                          className={`absolute top-0.5 left-0.5 size-4.5 rounded-full border-2 border-machine ${isLast ? "bg-machine" : "bg-shop"}`}
                        />
                        <h4 className="text-lg leading-tight font-semibold">
                          {name}
                        </h4>
                        <p className="mt-2 max-w-[36ch] leading-relaxed text-ink-soft">
                          {detail}
                        </p>
                      </li>
                    );
                  })}
                </ol>
              </div>
            ))}
          </div>
        </div>
      </section>
      <Suspense>
        <LatestArticles />
      </Suspense>
    </>
  );
}
