import Link from "next/link";
import { z } from "zod";
import { DailyChart } from "@/components/admin/daily-chart";
import { Tabs } from "@/components/admin/workspace";
import { TextField } from "@/components/forms/fields";
import { buttonStyles } from "@/components/ui/button-styles";
import { linkStyles, PageHeading, Panel, Table } from "@/components/ui/panels";
import { requireAdmin } from "@/lib/auth/admin";

export const metadata = { title: "Analytics" };

const path = "/admin/analytics";
const DAY = 86_400_000;
const periods = [7, 30, 90];

type Named = { name: string; visits: number };
type Figures = Record<string, { events: number; visits: number } | undefined>;
type Report = {
  since: string | null;
  days: { day: string; visits: number; pages: number }[];
  current: Figures;
  previous: Figures;
  requests: {
    current: number;
    previous: number;
    replied: number;
    hours: number | null;
  };
  searches: { total: number; empty: number };
  search_visits: { searched: number; opened: number };
  terms: { query: string; searches: number; empty: number }[];
  empty_terms: { query: string; searches: number }[];
  machines: {
    id: string;
    name: string;
    shown: number | null;
    views: number | null;
    requests: number;
  }[];
  companies: {
    id: string;
    name: string;
    profile_views: number;
    listing_views: number;
    requests: number;
    replied: number;
    hours: number | null;
  }[];
  categories: {
    id: string;
    name: string;
    parent: string | null;
    views: number;
  }[];
  landing: Named[];
  referrers: Named[];
  devices: Named[];
  work: Record<
    "accounts" | "suppliers" | "submitted" | "published" | "rejected",
    number
  >;
};

const isoDay = (time: number) => new Date(time).toISOString().slice(0, 10);
const percent = (part: number, whole: number) =>
  whole ? `${Math.round((part / whole) * 100)}%` : "No data";
const duration = (hours: number | null) =>
  hours === null
    ? "No replies"
    : hours < 1
      ? `${Math.round(hours * 60)} min`
      : hours < 48
        ? `${Math.round(hours)} hours`
        : `${Math.round(hours / 24)} days`;

// The chosen days, or the last 30 when the address holds anything else.
function period(params: Record<string, string | string[] | undefined>) {
  const today = Date.parse(isoDay(Date.now()));
  const date = z.iso.date();
  const from = date.safeParse(params.from);
  const to = date.safeParse(params.to);
  if (from.success && to.success) {
    const [start, end] = [Date.parse(from.data), Date.parse(to.data)];
    if (start <= end && end <= today && end - start < 366 * DAY)
      return { from: from.data, to: to.data, days: undefined };
  }
  const days = periods.find((value) => String(value) === params.days) ?? 30;
  return { from: isoDay(today - (days - 1) * DAY), to: isoDay(today), days };
}

export default async function AdminAnalyticsPage({
  searchParams,
}: PageProps<"/admin/analytics">) {
  const { supabase } = await requireAdmin();
  const params = await searchParams;
  const { from, to, days } = period(params);
  const isRefused = Boolean(params.from || params.to) && days !== undefined;
  const range = { from_day: from, to_day: to };
  const [{ data, error }, articles] = await Promise.all([
    supabase.rpc("admin_analytics", range),
    supabase.rpc("admin_article_views", range),
  ]);
  if (error ?? articles.error) throw error ?? articles.error;
  const report = data as unknown as Report;
  const length = report.days.length;
  const previousStart = isoDay(Date.parse(from) - length * DAY);
  const canCompare = report.since !== null && report.since <= previousStart;

  const count = (figures: Figures, name: string, by: "events" | "visits") =>
    figures[name]?.[by] ?? 0;
  const tile = (label: string, name: string, by: "events" | "visits") => ({
    label,
    value: count(report.current, name, by),
    before: canCompare ? count(report.previous, name, by) : undefined,
  });
  const tiles = [
    tile("Visits", "page", "visits"),
    tile("Pages opened", "page", "events"),
    tile("Machine views", "listing_view", "events"),
    tile("Searches", "search", "events"),
    {
      label: "Quote requests",
      value: report.requests.current,
      before: report.requests.previous,
    },
  ];
  const steps = [
    {
      label: "Visits that opened a machine",
      value: count(report.current, "listing_view", "visits"),
    },
    {
      label: "Visits that opened the quote form",
      value: count(report.current, "rfq_start", "visits"),
    },
    { label: "Quote requests sent", value: report.requests.current },
    { label: "Quote requests answered", value: report.requests.replied },
  ];
  const highest = Math.max(1, ...steps.map(({ value }) => value));

  return (
    <>
      <PageHeading title="Analytics" />
      <div className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-b border-line">
        <Tabs
          label="Period"
          className="border-b-0"
          tabs={periods.map((value) => ({
            href: `${path}?days=${value}`,
            label: `Last ${value} days`,
            isCurrent: value === days,
          }))}
        />
        <form action={path} className="flex flex-wrap items-end gap-3 pb-3">
          <TextField
            name="from"
            label="From"
            type="date"
            required
            defaultValue={from}
          />
          <TextField
            name="to"
            label="To"
            type="date"
            required
            defaultValue={to}
          />
          <button type="submit" className={buttonStyles("outline")}>
            Show
          </button>
        </form>
      </div>
      {isRefused && (
        <p role="alert" className="mb-5 font-medium text-red-800">
          Choose a start before the end, no later than today, and at most 366
          days. This shows the last {length} days.
        </p>
      )}
      {!report.since && (
        <p className="mb-5 rounded-plate border border-line bg-white p-5">
          No visits have been counted yet. Counting starts with the next person
          who opens the public site. Quote requests are always included.
        </p>
      )}

      <ul className="mb-5 grid grid-cols-2 gap-px overflow-hidden rounded-plate border border-line bg-line xl:grid-cols-5">
        {tiles.map(({ label, value, before }) => (
          <li key={label} className="bg-white px-5 py-4 max-xl:last:col-span-2">
            <p className="text-ink-soft">{label}</p>
            <p className="mt-1 text-2xl font-bold">
              {value.toLocaleString("en")}
            </p>
            <p className="text-sm text-ink-soft">
              {before === undefined
                ? "No earlier period yet"
                : `${before.toLocaleString("en")} in the ${length} days before`}
            </p>
          </li>
        ))}
      </ul>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <Panel title="Visits per day">
          <DailyChart days={report.days} />
        </Panel>
        <Panel title="From machine to quote">
          <ol className="grid gap-4">
            {steps.map(({ label, value }) => (
              <li key={label}>
                <p className="flex justify-between gap-4">
                  {label}
                  <strong className="tabular-nums">{value}</strong>
                </p>
                <div aria-hidden="true" className="mt-1.5 h-2 bg-shop">
                  <div
                    className="h-full rounded-r-[4px] bg-machine-line"
                    style={{ width: `${(value / highest) * 100}%` }}
                  />
                </div>
              </li>
            ))}
          </ol>
          <p className="mt-4 text-ink-soft">
            {report.requests.hours !== null &&
              `Typical first reply after ${duration(report.requests.hours)}. `}
            Requests still without a reply:{" "}
            {report.requests.current - report.requests.replied}.
          </p>
        </Panel>
      </div>

      <h2 className="mt-8 mb-3 text-xl font-bold">Machines and suppliers</h2>
      <div className="grid gap-5">
        <Table
          label="Machines"
          columns={[
            "Machine",
            "Shown",
            "Opened",
            "Opened of shown",
            "Requests",
          ]}
          isEmpty={report.machines.length === 0}
          emptyText="No machines were shown or opened in this period."
        >
          {report.machines.map((machine) => (
            <tr key={machine.id}>
              <td>
                <Link
                  href={`/admin/listings/${machine.id}`}
                  className={linkStyles}
                >
                  {machine.name}
                </Link>
              </td>
              <td>{machine.shown ?? 0}</td>
              <td>{machine.views ?? 0}</td>
              <td>{percent(machine.views ?? 0, machine.shown ?? 0)}</td>
              <td>{machine.requests}</td>
            </tr>
          ))}
        </Table>
        <Table
          label="Suppliers"
          columns={[
            "Supplier",
            "Profile views",
            "Machine views",
            "Requests",
            "Answered",
            "Typical reply time",
          ]}
          isEmpty={report.companies.length === 0}
          emptyText="No supplier was viewed or asked in this period."
        >
          {report.companies.map((company) => (
            <tr key={company.id}>
              <td>
                <Link
                  href={`/admin/suppliers/${company.id}`}
                  className={linkStyles}
                >
                  {company.name}
                </Link>
              </td>
              <td>{company.profile_views}</td>
              <td>{company.listing_views}</td>
              <td>{company.requests}</td>
              <td>
                {company.requests
                  ? `${company.replied} (${percent(company.replied, company.requests)})`
                  : "None asked"}
              </td>
              <td>{company.requests ? duration(company.hours) : ""}</td>
            </tr>
          ))}
        </Table>
      </div>

      <h2 className="mt-8 mb-3 text-xl font-bold">Articles</h2>
      <Table
        label="Articles"
        columns={[
          "Article",
          "Views",
          "Visits",
          "Then opened a machine",
          "Then opened a quote form",
        ]}
        isEmpty={articles.data!.length === 0}
        emptyText="No article was opened in this period."
      >
        {articles.data!.map((article) => (
          <tr key={article.id}>
            <td>
              <Link
                href={`/admin/articles/${article.id}`}
                className={linkStyles}
              >
                {article.title}
              </Link>
            </td>
            <td>{article.views}</td>
            <td>{article.visits}</td>
            <td>{article.opened_machine}</td>
            <td>{article.opened_quote}</td>
          </tr>
        ))}
      </Table>

      <h2 className="mt-8 mb-3 text-xl font-bold">Searches</h2>
      <p className="mb-3 text-ink-soft">
        Searches: {report.searches.total}, of which {report.searches.empty}{" "}
        without a result (
        {percent(report.searches.empty, report.searches.total)}).{" "}
        {report.search_visits.opened} of {report.search_visits.searched} visits
        that searched then opened a machine.
      </p>
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <Ranking
          title="Most searched"
          empty="No searches in this period."
          rows={report.terms.map((term) => [term.query, term.searches])}
        />
        <Ranking
          title="Searched, nothing found"
          empty="Every search found something."
          rows={report.empty_terms.map((term) => [term.query, term.searches])}
        />
      </div>

      <h2 className="mt-8 mb-3 text-xl font-bold">Where visits come from</h2>
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <Ranking
          title="Site they came from"
          rows={report.referrers.map(({ name, visits }) => [name, visits])}
        />
        <Ranking
          title="First page"
          rows={report.landing.map(({ name, visits }) => [name, visits])}
        />
        <Ranking
          title="Device"
          rows={report.devices.map(({ name, visits }) => [
            name.charAt(0).toUpperCase() + name.slice(1),
            visits,
          ])}
        />
        <Ranking
          title="Categories opened"
          empty="No category was opened in this period."
          rows={report.categories.map(({ name, parent, views }) => [
            parent ? `${parent}: ${name}` : name,
            views,
          ])}
        />
      </div>

      <h2 className="mt-8 mb-3 text-xl font-bold">Marketplace work</h2>
      <div className="grid gap-5 lg:grid-cols-2">
        <Ranking
          title="In this period"
          rows={[
            ["New accounts", report.work.accounts],
            ["New suppliers", report.work.suppliers],
            ["Listings sent for review", report.work.submitted],
            ["Listings published", report.work.published],
            ["Listings rejected", report.work.rejected],
          ]}
        />
      </div>

      <details className="mt-8 rounded-plate border border-line bg-white p-5">
        <summary className="min-h-6 cursor-pointer font-semibold">
          How this is counted
        </summary>
        <ul className="mt-3 grid max-w-[75ch] list-disc gap-2 pl-5">
          <li>Days start and end at midnight UTC.</li>
          <li>
            A visit is one browser tab on one day. The same person in two tabs
            counts twice. Your own visits count too.
          </li>
          <li>
            Shown means the machine was on a search or category page someone
            opened. Opened means its own page was opened, from anywhere, so it
            can be more than shown.
          </li>
          <li>
            A supplier answered when it sent a first message or quote. The
            typical reply time is the middle one: half were faster, half slower.
            Requests without a reply are left out of it.
          </li>
          <li>
            Known robots and browsers that ask not to be tracked are left out.
            No names, emails or IP addresses are kept, and a search that looks
            like an email address or telephone number is counted without its
            text.
          </li>
          <li>
            Details are kept for 90 days. After that only the number of visits,
            pages, machine views and searches per day remains, so the lists
            above cover the last 90 days at most.
          </li>
        </ul>
      </details>
    </>
  );
}

function Ranking({
  title,
  rows,
  empty = "No visits in this period.",
}: {
  title: string;
  rows: [string, number][];
  empty?: string;
}) {
  return (
    <section className="min-w-0 rounded-plate border border-line bg-white p-5">
      <h3 className="font-bold">{title}</h3>
      {rows.length === 0 ? (
        <p className="mt-2 text-ink-soft">{empty}</p>
      ) : (
        <dl className="mt-2 divide-y divide-line">
          {rows.map(([name, value]) => (
            <div key={name} className="flex justify-between gap-4 py-2">
              <dt className="min-w-0 break-words">{name}</dt>
              <dd className="font-semibold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}
