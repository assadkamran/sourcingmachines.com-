import { z } from "zod";
import { SPECIFICATION_LIMITS, stripBullet } from "@/lib/utils/specifications";

// Before the server makes it smaller. Keep bodySizeLimit in next.config.ts above it.
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

export const required = (label: string, max: number, min = 1) =>
  z
    .string({ error: `${label} is required` })
    .trim()
    .min(min, min > 1 ? `${label} is too short` : `${label} is required`)
    .max(max, `${label} is longer than ${max} characters`);

export const optional = (label: string, max: number) =>
  z
    .string()
    .trim()
    .max(max, `${label} is longer than ${max} characters`)
    .transform((value) => value || null)
    .nullish()
    .transform((value) => value ?? null);

const optionalNumber = (label: string, min: number, max: number, int = true) =>
  z
    .string()
    .trim()
    .nullish()
    .transform((value) => (value ? Number(value) : null))
    .refine(
      (value) =>
        value === null ||
        (Number.isFinite(value) &&
          value >= min &&
          value <= max &&
          (!int || Number.isInteger(value))),
      `${label} must be a ${int ? "whole " : ""}number from ${min} to ${max}`,
    );

const country = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{2}$/, "Country must be a two-letter code, such as CN");

export const slug = z
  .string()
  .trim()
  .max(80, "Web address is longer than 80 characters")
  .regex(
    /^([a-z0-9]+(-[a-z0-9]+)*)?$/,
    "Web address can use lowercase letters, numbers and single hyphens",
  );

export const idSchema = z.uuid("Choose an item from the list");

export const reasonSchema = required("Reason", 2000);

// The editor sends the rows as JSON.
const specifications = z
  .string()
  .default("[]")
  .transform((text, context) => {
    try {
      return JSON.parse(text) as unknown;
    } catch {
      context.addIssue("Reload the page and enter the specifications again");
      return z.NEVER;
    }
  })
  .pipe(
    z
      .array(
        z.object({
          section: z
            .string()
            .trim()
            .max(
              SPECIFICATION_LIMITS.section,
              `Section name is longer than ${SPECIFICATION_LIMITS.section} characters`,
            )
            .default(""),
          label: z.string().trim(),
          value: z.string().trim(),
        }),
      )
      .max(
        SPECIFICATION_LIMITS.rows,
        `Use at most ${SPECIFICATION_LIMITS.rows} specifications`,
      ),
  )
  .transform((rows, context) =>
    rows.map(({ section, label, value }) => {
      const name = (label || value).slice(0, 60);
      if (!label || !value)
        context.addIssue(`Specification "${name}" needs a name and a value`);
      if (
        label.length > SPECIFICATION_LIMITS.label ||
        value.length > SPECIFICATION_LIMITS.value
      )
        context.addIssue(
          `Specification "${name}" is too long. A name can have ${SPECIFICATION_LIMITS.label} characters and a value ${SPECIFICATION_LIMITS.value}`,
        );
      return section ? { section, label, value } : { label, value };
    }),
  );

// One feature per line. Bullets from a pasted list are dropped.
const features = z
  .string()
  .default("")
  .transform((text) =>
    text.split("\n").map(stripBullet).filter(Boolean).join("\n"),
  )
  .pipe(z.string().max(10000, "Features are longer than 10000 characters"));

export const listingSchema = z
  .object({
    category_id: z.uuid("Choose a category"),
    title: required("Title", 160, 3),
    slug,
    condition: z.enum(["new", "used", "refurbished"], {
      error: "Choose a condition",
    }),
    description: required("Description", 4000),
    manufacturer: optional("Manufacturer", 120),
    model: optional("Model", 120),
    year: optionalNumber("Year", 1900, 2100),
    city: optional("City", 80),
    province: optional("Province", 80),
    country_code: country,
    origin: optional("Origin", 120),
    price_visibility: z.enum(["quote_only", "indicative"]),
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^([A-Z]{3})?$/, "Currency must be a three-letter code, like USD")
      .default(""),
    indicative_price: optionalNumber("Price", 0.01, 999999999999, false),
    quantity: optionalNumber("Quantity", 1, 1000000),
    lead_time: optional("Lead time", 200),
    warranty: optional("Warranty", 1000),
    video_url: optional("Video link", 500).refine(
      (value) => value === null || /^https:\/\/\S+$/.test(value),
      "Video link must start with https://",
    ),
    features,
    specifications,
    search_terms: z.string().trim().max(500).default(""),
  })
  .superRefine((value, context) => {
    if (
      value.price_visibility === "indicative" &&
      (!value.currency || value.indicative_price === null)
    ) {
      context.addIssue("An indicative price needs an amount and a currency");
    }
  })
  // The database refuses a hidden price on a quote-only listing.
  .transform((value) =>
    value.price_visibility === "quote_only"
      ? { ...value, currency: null, indicative_price: null }
      : value,
  );

export const organizationSchema = z.object({
  name: required("Company name", 160, 2),
  summary: z
    .string()
    .trim()
    .max(2000, "Summary is longer than 2000 characters")
    .default(""),
  city: optional("City", 80),
  province: optional("Province", 80),
});

export const newOrganizationSchema = organizationSchema.extend({
  slug,
  country_code: country,
});

export const categorySchema = z.object({
  name: required("Name", 80, 2),
  slug,
  short_name: optional("Short name", 40).refine(
    (value) => value === null || value.length >= 2,
    "Short name is too short",
  ),
  description: z
    .string()
    .trim()
    .max(500, "Description is longer than 500 characters")
    .default(""),
  parent_id: z
    .union([z.literal(""), z.uuid("Choose a parent from the list")])
    .default("")
    .transform((value) => value || null),
  sort_order: optionalNumber("Order", 0, 10000).transform(
    (value) => value ?? 0,
  ),
  is_active: z
    .literal("on")
    .nullish()
    .transform((value) => value === "on"),
});

export const imageSchema = z.object({
  alt_text: required("Photo description", 300),
  sort_order: optionalNumber("Order", 0, 1000).transform((value) => value ?? 0),
});

export const listingActions = [
  "publish",
  "reject",
  "unpublish",
  "suspend",
  "reactivate",
  "archive",
  "restore",
] as const;
export const organizationActions = [
  "approve",
  "request_changes",
  "reject",
  "suspend",
  "reactivate",
] as const;
export const rfqStatuses = [
  "open",
  "replied",
  "negotiating",
  "closed",
  "cancelled",
] as const;

export const memberSchema = z.object({
  email: z.email("Enter a valid email address"),
  role: z.enum(["owner", "member"], { error: "Choose a role" }),
  reason: reasonSchema,
});

export const ownerInviteSchema = memberSchema.omit({ role: true });

export function slugify(text: string): string {
  return text
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 80)
    .replace(/^-+|-+$/g, "");
}

// Addresses to try for a new product, best first. Several suppliers may sell the same
// machine, so the supplier's name comes next, and a code when that is taken too.
export function listingAddresses(title: string, supplier: string): string[] {
  const cut = (text: string, length: number) =>
    slugify(text).slice(0, length).replace(/-+$/, "");
  // A title in Chinese characters leaves nothing to build an address from.
  const code = `${cut(title, 70) || "machine"}-${crypto.randomUUID().slice(0, 6)}`;
  const base = cut(title, 80);
  const name = cut(supplier, 30);
  return [
    ...(base ? [base] : []),
    ...(base && name ? [`${cut(title, 49)}-${name}`] : []),
    code,
  ];
}

// The browser's file type is only a claim, so look at the first bytes.
export function imageTypeOf(
  bytes: Uint8Array,
): { type: string; extension: string } | null {
  const starts = (offset: number, signature: number[]) =>
    signature.every((byte, index) => bytes[offset + index] === byte);

  if (starts(0, [0xff, 0xd8, 0xff]))
    return { type: "image/jpeg", extension: "jpg" };
  if (starts(0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    return { type: "image/png", extension: "png" };
  if (
    starts(0, [0x52, 0x49, 0x46, 0x46]) &&
    starts(8, [0x57, 0x45, 0x42, 0x50])
  )
    return { type: "image/webp", extension: "webp" };
  return null;
}
