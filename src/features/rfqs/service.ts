import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { rfqSchema } from "@/lib/validation/rfq";
import type { Database, TablesInsert } from "@/types/database";

// Server code for quote requests. The form, dashboards and actions call these
// with the signed-in user's own client, so row level security applies as well.
// One person can be a buyer here and a supplier there, so the two sides never
// share a query: pick the function for the side the page is about.

type Client = SupabaseClient<Database>;

export type CreateRfqResult =
  { ok: true; id: string; reference: string } | { ok: false; errors: string[] };

export async function createRfq(
  supabase: Client,
  input: unknown,
): Promise<CreateRfqResult> {
  const fail = (...errors: string[]) => ({ ok: false as const, errors });

  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return fail("Sign in to request a quote");

  const parsed = rfqSchema.safeParse(input);
  if (!parsed.success)
    return fail(...parsed.error.issues.map(({ message }) => message));

  const listing = await supabase
    .from("listings")
    .select("organization_id")
    .eq("id", parsed.data.listing_id)
    .eq("status", "approved")
    .maybeSingle();
  if (listing.error) return fail("The request was not sent. Try again.");
  if (!listing.data) return fail("This listing is not open for quote requests");

  // The supplier has to know who is asking.
  const profile = await supabase
    .from("profiles")
    .select("full_name, country_code")
    .eq("id", auth.user.id)
    .single();
  if (profile.error) return fail("The request was not sent. Try again.");
  if (!profile.data.full_name || !profile.data.country_code)
    return fail("Add your name and country to your profile first");

  const membership = await supabase
    .from("organization_members")
    .select("organization_id")
    .eq("organization_id", listing.data.organization_id)
    .eq("user_id", auth.user.id)
    .maybeSingle();
  if (membership.error) return fail("The request was not sent. Try again.");
  if (membership.data)
    return fail("You cannot request a quote from your own company");

  const { data, error } = await supabase
    .from("rfqs")
    // A trigger sets the buyer, supplier and listing title. The database refuses
    // them as input, but the generated types do not know that.
    .insert(parsed.data as TablesInsert<"rfqs">)
    .select("id, reference")
    .single();
  if (error) {
    const isOurs =
      ["42501", "23514"].includes(error.code) &&
      !/violates|permission denied/.test(error.message);
    return fail(
      isOurs ? error.message : "The request was not sent. Try again.",
    );
  }
  return { ok: true, ...data };
}

const columns =
  "id, reference, listing_id, listing_title, organization_id, buyer_id, quantity, destination_country, target_timeline, message, status, created_at, last_message_at, last_message_by";

export const RFQS_PER_PAGE = 50;

export type RfqStatus = Database["public"]["Enums"]["rfq_status"];
type ListOptions = { status?: RfqStatus; page?: number; limit?: number };

type Parties =
  Database["public"]["Functions"]["rfq_parties"]["Returns"][number];

// Names come from a database function that leaves out email addresses.
async function withParties<Row extends { id: string }>(
  supabase: Client,
  rows: Row[],
): Promise<(Row & { parties: Parties | undefined })[]> {
  if (rows.length === 0) return [];
  const { data, error } = await supabase.rpc("rfq_parties", {
    rfq_ids: rows.map(({ id }) => id),
  });
  if (error) throw error;
  return rows.map((row) => ({
    ...row,
    parties: data.find(({ rfq_id }) => rfq_id === row.id),
  }));
}

const range = ({ page = 1, limit = RFQS_PER_PAGE }: ListOptions) =>
  [(page - 1) * limit, page * limit - 1] as const;

// Buyer side: requests this person sent.
export async function listSentRfqs(
  supabase: Client,
  options: ListOptions = {},
) {
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { rfqs: [], total: 0 };
  let query = supabase
    .from("rfqs")
    .select(columns, { count: "exact" })
    .eq("buyer_id", auth.user.id)
    .order("last_message_at", { ascending: false })
    .order("id")
    .range(...range(options));
  if (options.status) query = query.eq("status", options.status);
  const { data, error, count } = await query;
  if (error) throw error;
  return { rfqs: await withParties(supabase, data), total: count ?? 0 };
}

// Supplier side: requests these companies received. Keeps only approved companies
// the person belongs to, so an admin or a buyer gets nothing here. Their own
// requests stay on the buyer side, even after they join the supplier.
export async function listReceivedRfqs(
  supabase: Client,
  organizationIds: string[],
  options: ListOptions = {},
) {
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { rfqs: [], total: 0 };
  const memberships = await supabase
    .from("organization_members")
    .select("organization_id, organizations(status)")
    .eq("user_id", auth.user.id)
    .in("organization_id", organizationIds);
  if (memberships.error) throw memberships.error;
  const own = memberships.data
    .filter(({ organizations }) => organizations.status === "approved")
    .map(({ organization_id }) => organization_id);
  if (own.length === 0) return { rfqs: [], total: 0 };
  let query = supabase
    .from("rfqs")
    .select(columns, { count: "exact" })
    .in("organization_id", own)
    .neq("buyer_id", auth.user.id)
    .order("last_message_at", { ascending: false })
    .order("id")
    .range(...range(options));
  if (options.status) query = query.eq("status", options.status);
  const { data, error, count } = await query;
  if (error) throw error;
  return { rfqs: await withParties(supabase, data), total: count ?? 0 };
}

// One request, only if the person is on the side the page or action is for.
export async function findRfq(
  supabase: Client,
  side: "buyer" | "supplier",
  rfqId: string,
) {
  const id = z.uuid().safeParse(rfqId);
  const { data: auth } = await supabase.auth.getUser();
  if (!id.success || !auth.user) return null;
  const { data: rfq, error } = await supabase
    .from("rfqs")
    .select(columns)
    .eq("id", id.data)
    .maybeSingle();
  if (error) throw error;
  if (!rfq) return null;
  const isBuyer = rfq.buyer_id === auth.user.id;
  if (side === "buyer") return isBuyer ? rfq : null;
  if (isBuyer) return null;
  const membership = await supabase
    .from("organization_members")
    .select("organizations(status)")
    .eq("organization_id", rfq.organization_id)
    .eq("user_id", auth.user.id)
    .maybeSingle();
  if (membership.error) throw membership.error;
  return membership.data?.organizations.status === "approved" ? rfq : null;
}

// Everything shown on a conversation page. Call findRfq first.
export async function getConversation(supabase: Client, rfqId: string) {
  const [messages, history, parties] = await Promise.all([
    supabase
      .from("rfq_messages")
      .select(
        "id, sender_id, sender_party, kind, body, currency, price, valid_until, lead_time, created_at",
      )
      .eq("rfq_id", rfqId)
      .order("created_at"),
    supabase.rpc("rfq_status_history", { rfq_id: rfqId }),
    supabase.rpc("rfq_parties", { rfq_ids: [rfqId] }),
  ]);
  const error = messages.error ?? history.error ?? parties.error;
  if (error) throw error;
  return {
    messages: messages.data ?? [],
    history: history.data ?? [],
    parties: parties.data?.[0],
  };
}
