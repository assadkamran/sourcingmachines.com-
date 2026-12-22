export type Category = {
  id: string;
  parentId: string | null;
  slug: string;
  name: string;
  shortName: string;
  description: string;
  subcategories: string[];
  image: { src: string; alt: string } | null;
};
