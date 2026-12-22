import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { formatDate } from "@/components/ui/panels";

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

export function actorName(
  event: Pick<AuditEvent, "actor_id" | "actor_is_admin">,
  emails: Map<string, string>,
): string {
  if (!event.actor_id) return "System setup";
  const name = emails.get(event.actor_id) ?? "Deleted account";
  return event.actor_is_admin ? `${name} (admin)` : name;
}

export function describeEvent(event: AuditEvent): string {
  const action = event.action.replaceAll("_", " ");
  const text = action.charAt(0).toUpperCase() + action.slice(1);
  const details = event.details as { fields?: string[]; role?: string } | null;
  if (event.old_status && event.new_status)
    return `${text}: ${event.old_status} to ${event.new_status}`;
  if (details?.fields)
    return `${text}: ${details.fields.join(", ").replaceAll("_", " ")}`;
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
