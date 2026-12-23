import type {
  Listing,
  ListingCondition,
  ListingPrice,
} from "@/features/listings/types";

const conditionLabels: Record<ListingCondition, string> = {
  new: "New",
  used: "Used",
  refurbished: "Refurbished",
};

export function formatCondition(condition: ListingCondition): string {
  return conditionLabels[condition];
}

const countries = new Intl.DisplayNames("en", { type: "region" });

export function countryName(code: string): string {
  return countries.of(code) ?? code;
}

export function formatLocation({
  city,
  province,
  country,
}: Listing["location"]) {
  return [...new Set([city, province, country])].filter(Boolean).join(", ");
}

// "Orsteadt OT-360, 2018", leaving out what the supplier did not give.
export function formatMake({
  manufacturer,
  model,
  year,
}: Pick<Listing, "manufacturer" | "model" | "year">): string {
  return [[manufacturer, model].filter(Boolean).join(" "), year]
    .filter(Boolean)
    .join(", ");
}

export function formatPrice(price: ListingPrice): string {
  if (price.visibility === "quote_only") return "Price on request";

  // A guide price in whole numbers needs no decimals.
  return formatMoney(
    price.amount,
    price.currency,
    Number.isInteger(price.amount) ? 0 : 2,
  );
}

export function formatMoney(
  amount: number,
  currency: string,
  decimals = 2,
): string {
  return new Intl.NumberFormat("en", {
    style: "currency",
    currency,
    currencyDisplay: "code",
    minimumFractionDigits: decimals,
    maximumFractionDigits: 2,
  }).format(amount);
}
