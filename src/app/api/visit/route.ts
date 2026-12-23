import { z } from "zod";
import { allow, visitorAddress } from "@/lib/rate-limit";
import { createPublicClient } from "@/lib/supabase/public";

// Counts visits for the admin's analytics page. The visitor's address is used only for
// the limit in memory; it is never stored.
const eventSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("page"),
    visit: z.uuid(),
    path: z.string().max(200),
    from: z.string().max(120).optional(),
    device: z.enum(["phone", "tablet", "computer"]),
  }),
  z.object({
    kind: z.literal("results"),
    visit: z.uuid(),
    shown: z.array(z.string().max(120)).max(30),
    search: z.string().max(200),
    total: z.int().min(0).max(1_000_000),
  }),
]);

const robots =
  /bot|crawl|spider|slurp|preview|headless|lighthouse|curl|wget|python|monitor/i;

export async function POST(request: Request) {
  const nothing = new Response(null, { status: 204 });
  const agent = request.headers.get("user-agent") ?? "";
  if (!agent || robots.test(agent)) return nothing;
  if (request.headers.get("sec-fetch-site") !== "same-origin")
    return new Response(null, { status: 403 });
  if (!allow("visits", await visitorAddress()))
    return new Response(null, { status: 429 });
  const text = await request.text();
  if (text.length > 6000) return new Response(null, { status: 413 });
  let input: unknown;
  try {
    input = JSON.parse(text);
  } catch {
    return new Response(null, { status: 400 });
  }
  const event = eventSchema.safeParse(input);
  if (!event.success) return new Response(null, { status: 400 });

  const supabase = await createPublicClient();
  const { data } = event;
  const { error } =
    data.kind === "page"
      ? await supabase.rpc("record_page_view", {
          visit: data.visit,
          page_path: data.path,
          came_from: data.from,
          device_kind: data.device,
        })
      : await supabase.rpc("record_results", {
          visit: data.visit,
          shown: data.shown,
          search: data.search,
          total: data.total,
        });
  if (error) {
    console.error("A visit was not counted", error.message);
    return new Response(null, { status: 503 });
  }
  return nothing;
}
