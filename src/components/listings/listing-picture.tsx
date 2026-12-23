import Image from "next/image";
import type { ListingImage } from "@/features/listings/types";

type ListingPictureProps = {
  image: ListingImage | undefined;
  sizes: string;
  preload?: boolean;
};

// Fills its positioned parent.
export function ListingPicture({ image, sizes, preload }: ListingPictureProps) {
  if (!image)
    return (
      <p className="absolute inset-0 flex items-center justify-center text-ink-soft">
        No picture yet
      </p>
    );
  return (
    <Image
      src={image.src}
      alt={image.alt}
      fill
      sizes={sizes}
      preload={preload}
      // The image optimizer keeps copies that would outlive a suspended listing,
      // so uploads are served directly.
      unoptimized={/^\/(listing-images|supplier-files|article-images)\//.test(
        image.src,
      )}
      className="object-cover"
    />
  );
}
