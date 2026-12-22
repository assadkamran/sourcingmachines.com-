import { createPublicClient } from "@/lib/supabase/public";

const types: Record<string, string> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};
const uuid = "[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}";
const validPath = new RegExp(`^${uuid}/${uuid}/${uuid}\\.(jpg|png|webp)$`);

// Serves an uploaded picture while its listing is public. The bucket is private and
// this reads it as a visitor, so storage policies decide. For drafts, the listing
// pages add a signed token that Supabase issued to someone allowed to see the photo.
export async function GET(
  request: Request,
  { params }: RouteContext<"/listing-images/[...path]">,
) {
  const path = (await params).path.join("/");
  const extension = validPath.exec(path)?.[1];
  if (!extension) return new Response("Not found", { status: 404 });

  const token = new URL(request.url).searchParams.get("token");
  if (token) return signedImage(path, types[extension], token);

  const supabase = await createPublicClient();
  const { data } = await supabase.storage.from("listing-images").download(path);
  if (!data)
    return new Response("Not found", {
      status: 404,
      headers: { "Cache-Control": "no-store" },
    });

  return new Response(data.stream(), {
    headers: {
      "Content-Type": types[extension],
      "Content-Length": String(data.size),
      "X-Content-Type-Options": "nosniff",
      // Short, so a suspended listing's picture does not linger in browsers.
      "Cache-Control": "public, max-age=60",
    },
  });
}

async function signedImage(path: string, type: string, token: string) {
  const response = await fetch(
    `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/sign/listing-images/${path}?${new URLSearchParams({ token })}`,
    { cache: "no-store", signal: AbortSignal.timeout(10_000) },
  ).catch(() => null);
  if (!response?.ok)
    return new Response("Not found", {
      status: 404,
      headers: { "Cache-Control": "no-store" },
    });
  return new Response(response.body, {
    headers: {
      "Content-Type": type,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=300",
    },
  });
}
