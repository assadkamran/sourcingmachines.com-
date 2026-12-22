import type { SupabaseClient } from "@supabase/supabase-js";
import Image from "next/image";
import { ActionForm } from "@/components/forms/action-form";
import { TextField } from "@/components/forms/fields";
import type { ActionState, FormAction } from "@/lib/actions/result";
import type { Database } from "@/types/database";

type ListingImagesProps = {
  supabase: SupabaseClient<Database>;
  images: Database["public"]["Tables"]["listing_images"]["Row"][];
  // Left out when the listing is locked: the photos are then only shown.
  actions?: {
    add: FormAction;
    update: (
      imageId: string,
      ...rest: Parameters<FormAction>
    ) => Promise<ActionState>;
    remove: (imageId: string) => Promise<ActionState>;
  };
};

export async function ListingImages({
  supabase,
  images: unsorted,
  actions,
}: ListingImagesProps) {
  const images = unsorted.toSorted((a, b) => a.sort_order - b.sort_order);
  const stored = images
    .map(({ path }) => path)
    .filter((path) => !path.startsWith("/images/"));
  const signed = stored.length
    ? await supabase.storage
        .from("listing-images")
        .createSignedUrls(stored, 3600)
    : { data: [] };
  const urls = new Map(
    // Loaded through this site: browsers may not reach the database address.
    signed.data?.flatMap(({ path, signedUrl }) =>
      path && signedUrl
        ? [[path, `/listing-images/${path}${new URL(signedUrl).search}`]]
        : [],
    ),
  );

  return (
    <>
      {images.length === 0 && <p className="mb-4">No photos yet.</p>}
      <ul className="grid gap-6">
        {images.map((image) => {
          const source = urls.get(image.path) ?? image.path;
          return (
            <li
              key={image.id}
              className="grid gap-4 border-b border-line pb-6 last:border-0 last:pb-0 sm:grid-cols-[10rem_1fr]"
            >
              <div className="relative aspect-[4/3] bg-drawing">
                {/^\/(listing-)?images\//.test(source) && (
                  <Image
                    src={source}
                    alt={image.alt_text}
                    fill
                    unoptimized
                    className="object-contain"
                  />
                )}
              </div>
              {actions ? (
                <div className="grid gap-3">
                  <ActionForm
                    action={actions.update.bind(null, image.id)}
                    submitLabel="Save photo"
                    variant="outline"
                  >
                    <div className="grid grid-cols-[1fr_5rem] gap-3">
                      <TextField
                        name="alt_text"
                        label="Photo description"
                        required
                        maxLength={300}
                        defaultValue={image.alt_text}
                      />
                      <TextField
                        name="sort_order"
                        label="Order"
                        inputMode="numeric"
                        maxLength={4}
                        defaultValue={image.sort_order}
                      />
                    </div>
                  </ActionForm>
                  <ActionForm
                    action={actions.remove.bind(null, image.id)}
                    submitLabel="Remove photo"
                    variant="outline"
                    confirmMessage="Remove this photo? This cannot be undone."
                  />
                </div>
              ) : (
                <p className="break-words">{image.alt_text}</p>
              )}
            </li>
          );
        })}
      </ul>
      {actions && images.length < 12 && (
        <>
          <h3 className="mt-6 mb-3 text-lg font-bold">Add a photo</h3>
          <ActionForm
            action={actions.add}
            submitLabel="Upload photo"
            pendingLabel="Uploading"
            resetOnSuccess
          >
            <TextField
              name="file"
              label="Photo file"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              required
            />
            <div className="grid grid-cols-[1fr_5rem] gap-3">
              <TextField
                name="alt_text"
                label="Photo description"
                required
                maxLength={300}
                hint="What the photo shows, for people who cannot see it"
              />
              <TextField
                name="sort_order"
                label="Order"
                inputMode="numeric"
                maxLength={4}
                defaultValue={images.length}
              />
            </div>
          </ActionForm>
        </>
      )}
    </>
  );
}
