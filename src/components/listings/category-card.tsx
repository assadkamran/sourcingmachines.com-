import Image from "next/image";
import Link from "next/link";
import type { Category } from "@/features/categories/types";

function formatSubcategories(subcategories: Category["subcategories"]): string {
  // Sentence case, but leave names such as AOI alone.
  return subcategories
    .map(({ name }, index) =>
      index > 0 && /^[A-Z][a-z]/.test(name)
        ? name.charAt(0).toLowerCase() + name.slice(1)
        : name,
    )
    .join(", ");
}

type CategoryCardProps = {
  category: Category;
  isLarge?: boolean;
};

export function CategoryCard({ category, isLarge = false }: CategoryCardProps) {
  return (
    <Link
      href={`/categories/${category.slug}`}
      className="group flex h-full flex-col overflow-hidden rounded-plate border border-line bg-white hover:border-machine"
    >
      <span
        className={`relative block overflow-hidden bg-shop ${isLarge ? "aspect-[2/1]" : "aspect-[4/3]"}`}
      >
        {category.image && (
          <Image
            src={category.image.src}
            alt=""
            fill
            sizes={
              isLarge
                ? "(width >= 80rem) 620px, (width >= 64rem) 50vw, 100vw"
                : "(width >= 80rem) 300px, (width >= 64rem) 25vw, 50vw"
            }
            className="object-cover"
          />
        )}
      </span>
      <span className="flex flex-1 flex-col px-4 py-3.5">
        <span
          className={`leading-snug font-bold group-hover:underline ${isLarge ? "text-xl" : "text-lg max-sm:text-base"}`}
        >
          {category.name}
        </span>
        <span
          className={`mt-1 text-[0.9375rem] leading-snug text-ink-soft ${isLarge ? "" : "max-sm:hidden"}`}
        >
          {formatSubcategories(category.subcategories)}
        </span>
      </span>
    </Link>
  );
}
