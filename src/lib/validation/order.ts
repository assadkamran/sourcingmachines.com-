import { z } from "zod";
import { countryCodes } from "@/lib/utils/countries";
import { optional, reasonSchema, required } from "./admin";

export const saleCurrencies = ["USD", "EUR", "GBP"] as const;
export const MAX_QUANTITY = 100;

const amount = (label: string, isFreeAllowed: boolean) =>
  z
    .string({ error: `${label} is required` })
    .trim()
    .regex(
      /^\d{1,7}(\.\d{1,2})?$/,
      `${label} must be a number, such as 1250 or 1250.50`,
    )
    .refine(
      (value) => isFreeAllowed || Number(value) > 0,
      `${label} must be more than zero`,
    );

export const offerSchema = z.object({
  is_active: z
    .literal("on")
    .nullish()
    .transform((value) => value === "on"),
  price: amount("Price", false),
  shipping_cost: amount("Shipping cost", true),
  currency: z.enum(saleCurrencies, { error: "Choose a currency" }),
  stock: z.coerce
    .number({ error: "Stock must be a number" })
    .int("Stock must be a whole number")
    .min(0, "Stock cannot be less than 0")
    .max(100000, "Stock must be 100,000 or less"),
  // Codes, as in "DE, FR, US".
  countries: z
    .string({ error: "Enter the countries you send it to" })
    .transform((text) => [
      ...new Set(
        text
          .toUpperCase()
          .split(/[\s,;]+/)
          .filter(Boolean),
      ),
    ])
    .pipe(
      z
        .array(
          z.enum(countryCodes, {
            error: ({ input }) =>
              `${String(input).slice(0, 20)} is not a two-letter country code`,
          }),
        )
        .min(1, "Enter the countries you send it to"),
    ),
  delivery_time: required("Delivery time", 200),
  returns_policy: required("Returns", 2000),
  tax_note: required("Taxes and duties", 500),
  // The stock when the form was opened. Orders may have changed it since.
  expected_stock: z
    .string()
    .regex(/^\d*$/)
    .transform((value) => (value ? Number(value) : null)),
  reason: reasonSchema,
});

export const orderSchema = z.object({
  request_key: z.uuid("Reload the page and try again"),
  quantity: z.coerce
    .number({ error: "Quantity must be a number" })
    .int("Quantity must be a whole number")
    .min(1, "Quantity must be at least 1")
    .max(MAX_QUANTITY, `Quantity must be ${MAX_QUANTITY} or less`),
  expected_total: z.string().regex(/^\d+(\.\d{1,2})?$/, "Reload the page"),
  expected_currency: z.enum(saleCurrencies),
  ship_name: required("Name", 120),
  ship_company: optional("Company", 120),
  ship_address: required("Address", 300),
  ship_city: required("City", 120),
  ship_region: optional("State or region", 120),
  ship_postcode: optional("Postcode", 20),
  ship_country: z.enum(countryCodes, { error: "Choose a country" }),
  ship_phone: required("Phone number", 40, 5),
});

export const orderStatuses = [
  "awaiting_payment",
  "paid",
  "preparing",
  "shipped",
  "delivered",
  "cancelled",
  "refunded",
] as const;
export type OrderStatus = (typeof orderStatuses)[number];

// What an administrator may choose. The database allows the same steps and no others.
export const nextSteps: Partial<Record<OrderStatus, OrderStatus[]>> = {
  awaiting_payment: ["cancelled"],
  paid: ["preparing", "shipped"],
  preparing: ["shipped"],
  shipped: ["delivered"],
};
export const refundable: OrderStatus[] = [
  "paid",
  "preparing",
  "shipped",
  "delivered",
];

export const orderStepSchema = z.object({
  choice: z.enum(["cancelled", "preparing", "shipped", "delivered"], {
    error: "Choose a new status",
  }),
  tracking: optional("Tracking", 200),
  reason: reasonSchema,
});
