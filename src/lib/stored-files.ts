import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createPublicClient } from "@/lib/supabase/public";
import type { Database } from "@/types/database";

const types: Record<string, string> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  pdf: "application/pdf",
};

const notFound = () =>
  new Response("Not found", {
    status: 404,
    headers: { "Cache-Control": "no-store" },
  });

// Serves a file from a private bucket. Without a token it is read as a visitor, so the
// storage policies decide. A token was issued by Supabase to someone who may see it.
export async function serveStoredFile(
  request: Request,
  bucket: "listing-images" | "supplier-files" | "article-images",
  path: string,
) {
  const type = types[path.split(".").at(-1) ?? ""];
  if (!type) return notFound();
  const headers: Record<string, string> = {
    "Content-Type": type,
    "X-Content-Type-Options": "nosniff",
    // A PDF from a stranger is saved, not opened as a page of this site.
    ...(type === types.pdf && {
      "Content-Disposition": 'attachment; filename="document.pdf"',
    }),
  };

  const token = new URL(request.url).searchParams.get("token");
  if (token) {
    const response = await fetch(
      `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/sign/${bucket}/${path}?${new URLSearchParams({ token })}`,
      { cache: "no-store", signal: AbortSignal.timeout(10_000) },
    ).catch(() => null);
    if (!response?.ok) return notFound();
    return new Response(response.body, {
      headers: { ...headers, "Cache-Control": "private, max-age=300" },
    });
  }

  const supabase = await createPublicClient();
  const { data } = await supabase.storage.from(bucket).download(path);
  if (!data) return notFound();
  return new Response(data.stream(), {
    headers: {
      ...headers,
      "Content-Length": String(data.size),
      // Short, so a file that is taken down does not linger in browsers.
      "Cache-Control": "public, max-age=60",
    },
  });
}

// Addresses on this site for private files, by path. They stop working after 15 minutes.
export async function signedFiles(
  supabase: SupabaseClient<Database>,
  paths: string[],
  bucket: "supplier-files" | "article-images" = "supplier-files",
): Promise<Map<string, string>> {
  if (paths.length === 0) return new Map();
  const { data, error } = await supabase.storage
    .from(bucket)
    .createSignedUrls(paths, 900);
  if (error) throw error;
  return new Map(
    data.flatMap(({ path, signedUrl }) =>
      path && signedUrl
        ? [[path, `/${bucket}/${path}${new URL(signedUrl).search}`]]
        : [],
    ),
  );
}
