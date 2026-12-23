import { z } from "zod";
import { countryCodes } from "@/lib/utils/countries";
import { optional, required } from "./admin";

export const MIN_PASSWORD_LENGTH = 10;

const email = z.email("Enter a valid email address").max(254);

const newPassword = z
  .string()
  .min(
    MIN_PASSWORD_LENGTH,
    `Use at least ${MIN_PASSWORD_LENGTH} characters for the password`,
  )
  // The password hash ignores everything after 72 bytes.
  .refine(
    (value) => new TextEncoder().encode(value).length <= 72,
    "Use a shorter password, up to 72 characters",
  );

export const signUpSchema = z.object({
  // Only decides which page opens first. The database accepts no other values.
  intent: z.enum(["buyer", "supplier"], {
    error: "Choose whether you want to buy or sell",
  }),
  email,
  password: newPassword,
});

export const signInSchema = z.object({
  email,
  password: z.string().min(1, "Enter your password").max(200),
});

export const emailSchema = z.object({ email });

export const newPasswordSchema = z
  .object({ password: newPassword, repeat: z.string() })
  .refine(({ password, repeat }) => password === repeat, {
    error: "The two passwords are different",
  });

export const emailLinkSchema = z.object({
  token_hash: z.string().regex(/^[A-Za-z0-9_-]{16,200}$/),
  type: z.enum(["email", "recovery"]),
});

export const profileSchema = z.object({
  full_name: required("Your name", 120),
  company_name: optional("Company", 160),
  country_code: z.enum(countryCodes, { error: "Choose your country" }),
});

export const invitationSchema = z.object({
  email,
  role: z.enum(["owner", "member"], { error: "Choose a role" }),
});

// Accepts the whole link too, in case someone pastes that.
export const claimSchema = z.object({
  code: z
    .string()
    .trim()
    .transform((value) => value.split("#").at(-1) ?? "")
    .pipe(
      z.string().regex(/^[0-9a-f]{64}$/, "Enter the claim code from your link"),
    ),
});

// Where to go after sign-in or sign-up. Only pages of this site that do more with an
// account, so a crafted link cannot send someone elsewhere. The value can come from
// a link, a form, a cookie or the account's own data: check it each time it is used.
export function safeNext(value: unknown): string | null {
  return typeof value === "string" &&
    value.length <= 300 &&
    /^\/((account|admin|buyer|supplier)(\/[\w-]+)*|suppliers\/[a-z0-9-]+|machines\/[a-z0-9-]+\/request-quote)$/.test(
      value,
    )
    ? value
    : null;
}

// Keeps the wanted page on links between the sign-in and sign-up pages.
export const withNext = (path: string, next: string | null): string =>
  next ? `${path}?next=${encodeURIComponent(next)}` : path;
