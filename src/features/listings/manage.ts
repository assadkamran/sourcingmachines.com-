import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import sharp from "sharp";
import type { ActionState } from "@/lib/actions/result";
import { failed, invalid, notSaved } from "@/lib/actions/result";
import {
  idSchema,
  imageSchema,
  imageTypeOf,
  MAX_IMAGE_BYTES,
} from "@/lib/validation/admin";
import type { Database } from "@/types/database";

// Photo handling shared by the admin and supplier actions. Each action checks the
// person first. The client is theirs, so the database decides as well.

type Client = SupabaseClient<Database>;

const BUCKET = "listing-images";

// Re-encoding drops hidden data such as the place a phone took the photo, and
// refuses files that only look like pictures.
export async function cleanImage(
  bytes: Uint8Array,
  size = 2000,
): Promise<Buffer | null> {
  try {
    return await sharp(bytes, { limitInputPixels: 60_000_000 })
      .rotate()
      .resize({
        width: size,
        height: size,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: 82 })
      .toBuffer();
  } catch {
    return null;
  }
}

export async function addImage(
  supabase: Client,
  listingId: string,
  form: FormData,
): Promise<ActionState> {
  const id = idSchema.safeParse(listingId);
  const input = imageSchema.safeParse(Object.fromEntries(form));
  if (!id.success) return invalid(id.error);
  if (!input.success) return invalid(input.error);

  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0)
    return { errors: ["Choose an image file"] };
  if (file.size > MAX_IMAGE_BYTES)
    return { errors: ["The image is larger than 10 MB"] };
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!imageTypeOf(bytes))
    return { errors: ["The file is not a JPEG, PNG or WebP image"] };
  const image = await cleanImage(bytes);
  if (!image)
    return { errors: ["The image is damaged or too large. Try another file"] };

  const { data: listing } = await supabase
    .from("listings")
    .select("organization_id")
    .eq("id", id.data)
    .maybeSingle();
  if (!listing) return notSaved;

  const path = `${listing.organization_id}/${id.data}/${crypto.randomUUID()}.webp`;
  const upload = await supabase.storage
    .from(BUCKET)
    .upload(path, image, { contentType: "image/webp" });
  if (upload.error) return failed({ message: upload.error.message });

  const { error } = await supabase
    .from("listing_images")
    .insert({ ...input.data, listing_id: id.data, path });
  if (error) {
    await supabase.storage.from(BUCKET).remove([path]);
    return failed(error);
  }
  return { success: "Photo added." };
}

export async function updateImage(
  supabase: Client,
  imageId: string,
  form: FormData,
): Promise<ActionState> {
  const id = idSchema.safeParse(imageId);
  const input = imageSchema.safeParse(Object.fromEntries(form));
  if (!id.success) return invalid(id.error);
  if (!input.success) return invalid(input.error);

  const { data, error } = await supabase
    .from("listing_images")
    .update(input.data)
    .eq("id", id.data)
    .select("id")
    .maybeSingle();
  if (error) return failed(error);
  return data ? { success: "Photo saved." } : notSaved;
}

export async function removeImage(
  supabase: Client,
  imageId: string,
): Promise<ActionState> {
  const id = idSchema.safeParse(imageId);
  if (!id.success) return invalid(id.error);

  const { data, error } = await supabase
    .from("listing_images")
    .delete()
    .eq("id", id.data)
    .select("path")
    .maybeSingle();
  if (error) return failed(error);
  if (!data) return notSaved;
  // Demo images are files in public/, not in storage.
  if (!data.path.startsWith("/images/")) {
    const removal = await supabase.storage.from(BUCKET).remove([data.path]);
    if (removal.error) console.error("Image file not removed", removal.error);
  }
  return { success: "Photo removed." };
}
