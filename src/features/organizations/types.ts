export type Supplier = {
  id: string;
  slug: string;
  name: string;
  summary: string;
  location: { city: string | null; province: string | null; country: string };
  isDemo: boolean;
};
