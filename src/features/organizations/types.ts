export type Supplier = {
  id: string;
  slug: string;
  name: string;
  summary: string;
  location: { city: string | null; province: string | null; country: string };
  // Empty for demo companies and where no approval was recorded.
  approvedAt: string | null;
  isDemo: boolean;
};
