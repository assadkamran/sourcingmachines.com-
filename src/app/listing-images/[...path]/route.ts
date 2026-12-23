import { serveStoredFile } from "@/lib/stored-files";

const uuid = "[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}";
const validPath = new RegExp(`^${uuid}/${uuid}/${uuid}\\.(jpg|png|webp)$`);

// Shows an uploaded picture while its listing is public, or with a signed token.
export async function GET(
  request: Request,
  { params }: RouteContext<"/listing-images/[...path]">,
) {
  const path = (await params).path.join("/");
  if (!validPath.test(path)) return new Response("Not found", { status: 404 });
  return serveStoredFile(request, "listing-images", path);
}
