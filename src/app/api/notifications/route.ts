import { z } from "zod";
import { getSession } from "@/lib/auth/session";

const noStore = { "Cache-Control": "private, no-store" };

// How many notifications the signed-in person has not read, for the number in the menu.
export async function GET() {
  const { supabase, user } = await getSession();
  if (!user) return Response.json({ unread: 0 }, { headers: noStore });
  const { count, error } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .is("read_at", null);
  if (error) {
    console.error("Notifications were not counted", error.message);
    return Response.json({ unread: 0 }, { status: 503, headers: noStore });
  }
  return Response.json({ unread: count ?? 0 }, { headers: noStore });
}

const recordSchema = z.object({
  record: z.uuid(),
  side: z.enum(["buyer", "supplier"]),
});

// Marks the person's own notifications about one record as read. The page sends this
// after it opened, so a preloaded page does not count as read.
export async function POST(request: Request) {
  if (request.headers.get("sec-fetch-site") !== "same-origin")
    return new Response(null, { status: 403 });
  const { supabase, user } = await getSession();
  if (!user) return new Response(null, { status: 401 });
  const input = recordSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) return new Response(null, { status: 400 });
  const { data, error } = await supabase.rpc("mark_notifications_read", {
    record_id: input.data.record,
    record_side: input.data.side,
  });
  if (error) {
    console.error("Notifications were not marked as read", error.message);
    return new Response(null, { status: 503 });
  }
  return Response.json({ changed: data }, { headers: noStore });
}
