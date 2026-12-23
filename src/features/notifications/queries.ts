import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { PAGE_SIZE, statusLabel } from "@/components/ui/panels";
import type { Database } from "@/types/database";

export type NotificationItem = {
  id: string;
  title: string;
  // What it is about. Empty when the person may no longer see it.
  detail: string | null;
  href: string | null;
  // The record, for links to public pages, which cannot mark it as read themselves.
  record: { record: string; side: "buyer" | "supplier" };
  isPublicPage: boolean;
  createdAt: string;
  isUnread: boolean;
};

const listingDecisions: Record<string, string> = {
  approved: "Your listing was approved and is public",
  rejected: "Your listing was not approved",
  suspended: "Your listing was suspended",
  unpublished: "Your listing is a draft again",
  archived: "Your listing was archived",
  restored: "Your listing was restored as a draft",
};
const companyDecisions: Record<string, string> = {
  approved: "Your company was approved",
  changes_requested: "Your company needs changes before approval",
  rejected: "Your company was not approved",
  suspended: "Your company was suspended",
};

const orderNews: Record<string, string> = {
  paid: "We received your payment",
  preparing: "Your order is being prepared",
  shipped: "Your order was shipped",
  delivered: "Your order was delivered",
  cancelled: "Your order was cancelled",
  refunded: "Your order was refunded",
};

export async function listNotifications(
  supabase: SupabaseClient<Database>,
  page: number,
): Promise<{ items: NotificationItem[]; total: number; unread: number }> {
  const [list, unread] = await Promise.all([
    // Titles come through the person's own rights, so nothing hidden is shown here.
    supabase
      .from("notifications")
      .select(
        "*, organizations(name), listings(slug, title, status), articles(slug, title, status), rfqs(reference, listing_title), orders(reference, listing_title)",
        { count: "exact" },
      )
      .order("created_at", { ascending: false })
      .order("id")
      .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1),
    supabase
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .is("read_at", null),
  ]);
  if (list.error ?? unread.error) throw list.error ?? unread.error;
  return {
    items: list.data!.map(describe),
    total: list.count ?? 0,
    unread: unread.count ?? 0,
  };
}

type Row = Database["public"]["Tables"]["notifications"]["Row"] & {
  organizations: { name: string } | null;
  listings: { slug: string; title: string; status: string } | null;
  articles: { slug: string; title: string; status: string } | null;
  rfqs: { reference: string; listing_title: string } | null;
  orders: { reference: string; listing_title: string } | null;
};

function describe(row: Row): NotificationItem {
  const {
    side,
    outcome,
    organizations: company,
    listings: listing,
    rfqs,
  } = row;
  const supplier = company?.name ?? "The supplier";
  const base = {
    id: row.id,
    record: {
      record:
        row.rfq_id ??
        row.listing_id ??
        row.article_id ??
        row.order_id ??
        row.organization_id,
      side,
    },
    isPublicPage: row.kind.startsWith("followed_"),
    createdAt: row.created_at,
    isUnread: row.read_at === null,
  };
  const request = {
    detail: rfqs && `${rfqs.listing_title}, ${rfqs.reference}`,
    href: rfqs && `/${side}/rfqs/${row.rfq_id}`,
  };
  switch (row.kind) {
    case "followed_listing": {
      const isPublic = listing?.status === "approved" && company !== null;
      return {
        ...base,
        title: `${supplier} published a new product`,
        detail: isPublic ? listing.title : null,
        href: isPublic ? `/machines/${listing.slug}` : null,
      };
    }
    case "followed_article": {
      const article = row.articles;
      const isPublic = article?.status === "published";
      return {
        ...base,
        title: `New article about ${company?.name ?? "a supplier you follow"}`,
        detail: isPublic ? article.title : null,
        href: isPublic ? `/insights/${article.slug}` : null,
      };
    }
    case "rfq_received":
      return { ...base, ...request, title: "New quote request" };
    case "rfq_message":
      return {
        ...base,
        ...request,
        title: side === "buyer" ? `${supplier} replied` : "The buyer replied",
      };
    case "rfq_quote":
      return { ...base, ...request, title: `${supplier} sent you a quote` };
    case "rfq_status":
      return {
        ...base,
        ...request,
        title: `A quote request is now ${statusLabel(outcome ?? "")}`,
      };
    case "order_status":
      return {
        ...base,
        title: orderNews[outcome ?? ""] ?? "Your order changed",
        detail:
          row.orders && `${row.orders.listing_title}, ${row.orders.reference}`,
        href: row.orders && `/buyer/orders/${row.order_id}`,
      };
    case "listing_decision":
      return {
        ...base,
        title: listingDecisions[outcome ?? ""] ?? "Your listing was reviewed",
        detail: listing && listing.title,
        href: listing && `/supplier/listings/${row.listing_id}`,
      };
    case "company_decision":
      return {
        ...base,
        title: companyDecisions[outcome ?? ""] ?? "Your company was reviewed",
        detail: company && company.name,
        href: company && `/supplier/company/${row.organization_id}`,
      };
    default:
      return {
        ...base,
        title: "Your company's files or links were reviewed",
        detail: company && company.name,
        href: company && `/supplier/company/${row.organization_id}?tab=files`,
      };
  }
}
