import type { Specification } from "@/lib/utils/specifications";

export type ListingCondition = "new" | "used" | "refurbished";

export type ListingPrice =
  | { visibility: "quote_only" }
  | { visibility: "indicative"; currency: string; amount: number };

export type ListingImage = { src: string; alt: string };

// A fixed price at which SourcingMachines sells it. Each amount is for one.
export type ListingOffer = {
  price: number;
  shipping: number;
  currency: string;
  countries: string[];
  deliveryTime: string;
  returnsPolicy: string;
  taxNote: string;
  isAvailable: boolean;
};

export type Listing = {
  id: string;
  slug: string;
  title: string;
  categoryId: string;
  supplierSlug: string;
  supplierName: string;
  condition: ListingCondition;
  description: string;
  location: { city: string | null; province: string | null; country: string };
  manufacturer: string | null;
  model: string | null;
  year: number | null;
  price: ListingPrice;
  features: string[];
  specifications: Specification[];
  images: ListingImage[];
  origin: string | null;
  quantity: number | null;
  leadTime: string | null;
  warranty: string | null;
  videoUrl: string | null;
  isDemo: boolean;
  // Empty when it can only be quoted.
  offer: ListingOffer | null;
  seoTitle: string | null;
  seoDescription: string | null;
};

export type ListingSearch = {
  query?: string;
  categorySlug?: string;
  condition?: ListingCondition;
  manufacturer?: string;
  location?: string;
  price?: ListingPrice["visibility"];
  page?: number;
};

export type ListingPage = {
  listings: Listing[];
  total: number;
  page: number;
  pageCount: number;
};
