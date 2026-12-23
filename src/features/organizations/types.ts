export type Supplier = {
  id: string;
  slug: string;
  name: string;
  summary: string;
  location: { city: string | null; province: string | null; country: string };
  // Empty for demo companies and where no approval was recorded.
  approvedAt: string | null;
  isDemo: boolean;
  seoTitle: string | null;
  seoDescription: string | null;
};

export type SupplierFile = {
  id: string;
  kind: string;
  title: string;
  url: string;
};

// What a supplier may add to its page. All of it was asked for and approved.
export type SupplierExtras = {
  photos: SupplierFile[];
  credentials: SupplierFile[];
  links: { id: string; platform: string; url: string }[];
  contact: { email: string | null; phone: string | null } | null;
  categories: string[];
};
