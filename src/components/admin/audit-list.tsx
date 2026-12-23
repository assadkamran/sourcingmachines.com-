import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { formatDate, statusLabel } from "@/components/ui/panels";

type AuditEvent = Database["public"]["Tables"]["admin_audit_events"]["Row"];

export async function getEmails(
  supabase: SupabaseClient<Database>,
  ids: (string | null | undefined)[],
): Promise<Map<string, string>> {
  const unique = [...new Set(ids.filter((id): id is string => Boolean(id)))];
  if (unique.length === 0) return new Map();
  const { data, error } = await supabase.rpc("admin_user_emails", {
    user_ids: unique,
  });
  if (error) throw error;
  return new Map(data.map(({ user_id, email }) => [user_id, email]));
}

const kinds: Record<string, string> = {
  listing: "Listing",
  organization: "Supplier",
  category: "Category",
  article: "Article",
  rfq: "Quote request",
  order: "Order",
  admin: "Admin account",
  setting: "Application settings",
};

// The present name and page of each item in the log.
export async function getItems(
  supabase: SupabaseClient<Database>,
  events: Pick<AuditEvent, "entity_type" | "entity_id">[],
): Promise<Map<string, { name: string; href?: string }>> {
  const ids = (type: string) => [
    ...new Set(
      events
        .filter(({ entity_type }) => entity_type === type)
        .map(({ entity_id }) => entity_id),
    ),
  ];
  const [listings, suppliers, categories, rfqs, articles, orders, admins] =
    await Promise.all([
      supabase
        .from("listings")
        .select("id, name:title")
        .in("id", ids("listing")),
      supabase
        .from("organizations")
        .select("id, name")
        .in("id", ids("organization")),
      supabase.from("categories").select("id, name").in("id", ids("category")),
      supabase.from("rfqs").select("id, name:reference").in("id", ids("rfq")),
      supabase
        .from("articles")
        .select("id, name:title")
        .in("id", ids("article")),
      supabase
        .from("orders")
        .select("id, name:reference")
        .in("id", ids("order")),
      getEmails(supabase, ids("admin")),
    ]);
  const items = new Map<string, { name: string; href?: string }>();
  for (const { entity_type, entity_id } of events)
    items.set(entity_id, { name: kinds[entity_type] ?? entity_type });
  for (const [path, { data, error }] of Object.entries({
    listings,
    suppliers,
    categories,
    rfqs,
    articles,
    orders,
  })) {
    if (error) throw error;
    for (const { id, name } of data)
      items.set(id, { name, href: `/admin/${path}/${id}` });
  }
  for (const [id, email] of admins) items.set(id, { name: email });
  return items;
}

export function actorName(
  event: Pick<AuditEvent, "actor_id" | "actor_is_admin" | "entity_type">,
  emails: Map<string, string>,
): string {
  if (!event.actor_id)
    return event.entity_type === "order" ? "Automatic" : "System setup";
  const name = emails.get(event.actor_id) ?? "Deleted account";
  return event.actor_is_admin ? `${name} (admin)` : name;
}

export function describeEvent(event: AuditEvent): string {
  const action = event.action.replaceAll("_", " ");
  const text = action.charAt(0).toUpperCase() + action.slice(1);
  const details = event.details as {
    fields?: string[];
    role?: string;
    item?: string;
  } | null;
  if (event.old_status && event.new_status)
    return `${text}: ${statusLabel(event.old_status)} to ${statusLabel(event.new_status)}`;
  if (details?.fields)
    return `${text}: ${details.fields.join(", ").replaceAll("_", " ")}`;
  if (details?.item) return `${text}: ${details.item}`;
  if (details?.role) return `${text}: ${details.role}`;
  return text;
}

export async function AuditHistory({
  supabase,
  entityType,
  entityId,
}: {
  supabase: SupabaseClient<Database>;
  entityType: string;
  entityId: string;
}) {
  const { data: events, error } = await supabase
    .from("admin_audit_events")
    .select("*")
    .eq("entity_type", entityType)
    .eq("entity_id", entityId)
    .order("id", { ascending: false })
    .limit(20);
  if (error) throw error;
  if (events.length === 0) return <p>No changes recorded yet.</p>;
  const emails = await getEmails(
    supabase,
    events.map(({ actor_id }) => actor_id),
  );

  return (
    <ol className="divide-y divide-line">
      {events.map((event) => (
        <li key={event.id} className="py-3 break-words">
          <p className="font-semibold">{describeEvent(event)}</p>
          {event.reason && <p>Reason: {event.reason}</p>}
          <p className="text-sm text-ink-soft">
            {actorName(event, emails)}, {formatDate(event.created_at)} UTC
          </p>
        </li>
      ))}
    </ol>
  );
}
