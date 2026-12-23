export type Category = {
  id: string;
  parentId: string | null;
  slug: string;
  name: string;
  shortName: string;
  description: string;
  subcategories: { slug: string; name: string }[];
  seoTitle: string | null;
  seoDescription: string | null;
  image: { src: string; alt: string } | null;
};
