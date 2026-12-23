import { z } from "zod";
import { countryCodes } from "@/lib/utils/countries";
import { optional, required } from "./admin";

const checked = z
  .literal("on")
  .nullish()
  .transform((value) => value === "on");

// Only the name and country are needed for a draft. The database lists what is still
// missing when the application is submitted, so a draft can be saved half-finished.
export const companySchema = z.object({
  name: required("Company name", 160, 2),
  country_code: z.enum(countryCodes, { error: "Choose the country" }),
  registration_number: optional("Registration number", 60).refine(
    (value) =>
      value === null ||
      (/^[A-Za-z0-9][A-Za-z0-9 ./-]*$/.test(value) &&
        value.replace(/[^A-Za-z0-9]/g, "").length >= 3),
    "Registration number can use letters, numbers, spaces, dots, slashes and hyphens, with at least 3 letters or numbers",
  ),
  summary: optional("Company description", 2000),
  city: optional("City", 80),
  province: optional("Province", 80),
  business_address: optional("Business address", 500),
  contact_name: optional("Contact person's name", 120),
  contact_role: optional("Job title", 120),
  contact_phone: optional("Phone number", 30).refine(
    (value) =>
      value === null ||
      (/^\+?[0-9 ()./-]+$/.test(value) &&
        value.replace(/[^0-9]/g, "").length >= 6),
    "Enter a phone number with at least 6 digits, for example +86 755 1234 5678",
  ),
  show_email: checked,
  show_phone: checked,
});

export const fileKinds = {
  photo: "Factory or company photo",
  certificate: "CE or other certificate",
  award: "Award",
  license: "Business license",
  document: "Supporting document",
} as const;
export type FileKind = keyof typeof fileKinds;
export const publicKinds: FileKind[] = ["photo", "certificate", "award"];
export const privateKinds: FileKind[] = ["license", "document"];
export const isFileKind = (value: string): value is FileKind =>
  Object.hasOwn(fileKinds, value);

export const companyFileSchema = z
  .object({
    kind: z.enum(Object.keys(fileKinds) as [FileKind, ...FileKind[]], {
      error: "Choose what the file is",
    }),
    title: required("Description", 200),
    wants_public: checked,
  })
  .refine(
    ({ kind, wants_public }) => !wants_public || publicKinds.includes(kind),
    {
      error: "Licenses and supporting documents are never shown publicly",
    },
  );

export const platforms = {
  website: { label: "Website", hosts: null },
  linkedin: { label: "LinkedIn", hosts: ["linkedin.com"] },
  facebook: { label: "Facebook", hosts: ["facebook.com", "fb.com"] },
  instagram: { label: "Instagram", hosts: ["instagram.com"] },
  youtube: { label: "YouTube", hosts: ["youtube.com", "youtu.be"] },
  x: { label: "X", hosts: ["x.com", "twitter.com"] },
  tiktok: { label: "TikTok", hosts: ["tiktok.com"] },
  other: { label: "Other", hosts: null },
} as const;
type Platform = keyof typeof platforms;
export const platformLabel = (value: string) =>
  Object.hasOwn(platforms, value) ? platforms[value as Platform].label : value;

export const companyLinkSchema = z
  .object({
    platform: z.enum(Object.keys(platforms) as [Platform, ...Platform[]], {
      error: "Choose the kind of link",
    }),
    url: z
      .string()
      .trim()
      .max(300, "The link is longer than 300 characters")
      .transform((value, context) => {
        const url = URL.parse(value);
        if (
          url?.protocol !== "https:" ||
          url.username ||
          url.password ||
          url.port ||
          !/\.[a-z0-9-]{2,}$/.test(url.hostname) ||
          /^[\d.]+$/.test(url.hostname)
        ) {
          context.addIssue("Enter a full link that starts with https://");
          return z.NEVER;
        }
        return url;
      }),
    wants_public: checked,
  })
  // A label must not say LinkedIn over a link that goes somewhere else.
  .refine(
    ({ platform, url }) =>
      platforms[platform].hosts?.some(
        (host) => url.hostname === host || url.hostname.endsWith(`.${host}`),
      ) ?? true,
    { error: "This link does not belong to the site you chose" },
  )
  .transform(({ url, ...rest }) => ({ ...rest, url: url.toString() }));
