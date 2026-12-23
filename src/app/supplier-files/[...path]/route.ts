import { serveStoredFile } from "@/lib/stored-files";

const uuid = "[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}";
const validPath = new RegExp(`^${uuid}/${uuid}\\.(webp|pdf)$`);

// Shows a supplier's file while it is approved and public, or with a signed token.
export async function GET(
  request: Request,
  { params }: RouteContext<"/supplier-files/[...path]">,
) {
  const path = (await params).path.join("/");
  if (!validPath.test(path)) return new Response("Not found", { status: 404 });
  return serveStoredFile(request, "supplier-files", path);
}
