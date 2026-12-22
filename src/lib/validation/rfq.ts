import { z } from "zod";
import { countryCodes } from "@/lib/utils/countries";

export const quoteCurrencies = [
  "USD",
  "CNY",
  "EUR",
  "GBP",
  "JPY",
  "HKD",
  "AUD",
  "CAD",
] as const;

const text = (required: string, label: string, max: number) =>
  z
    .string({ error: required })
    .trim()
    .min(1, required)
    .max(max, `${label} is longer than ${max} characters`);

export const rfqSchema = z.object({
  listing_id: z.uuid("Choose a listing"),
  quantity: z.coerce
    .number({ error: "Quantity must be a number" })
    .int("Quantity must be a whole number")
    .min(1, "Quantity must be at least 1")
    .max(100000, "Quantity must be 100,000 or less"),
  destination_country: z
    .string()
    .trim()
    .toUpperCase()
    .pipe(z.enum(countryCodes, { error: "Choose a destination country" })),
  target_timeline: text("Say when you need it", "Timeline", 200),
  message: text("Write a message", "Message", 4000),
});

export const messageSchema = z.object({
  body: text("Write a message", "Message", 4000),
});

export const quoteSchema = z.object({
  price: z
    .string({ error: "Enter the total price" })
    .trim()
    .regex(
      /^\d{1,12}(\.\d{1,2})?$/,
      "Enter the total price as a number, such as 12500 or 12500.50",
    )
    .transform(Number)
    .refine((value) => value > 0, "The price must be more than zero"),
  currency: z.enum(quoteCurrencies, { error: "Choose a currency" }),
  valid_until: z.iso
    .date("Choose the last day the quote is valid")
    .refine(
      (value) => value >= new Date().toISOString().slice(0, 10),
      "The validity date is in the past",
    )
    .refine((value) => value < "2100-01-01", "Choose an earlier validity date"),
  lead_time: text("Enter the lead time", "Lead time", 200),
  body: text("Write the notes for this quote", "Notes", 4000),
});

// What a buyer may choose. The database allows the same moves and no others.
export const buyerStatuses = ["negotiating", "closed", "cancelled"] as const;
