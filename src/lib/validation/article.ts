import { z } from "zod";
import { articleBodySchema } from "@/lib/utils/article-body";
import { optional, required, slug } from "./admin";

export const seoSchema = z.object({
  seo_title: optional("Search title", 70),
  seo_description: optional("Search description", 200),
});

export const articleSchema = seoSchema.extend({
  title: required("Title", 160, 3),
  slug,
  excerpt: z
    .string()
    .trim()
    .max(400, "Summary is longer than 400 characters")
    .default(""),
  byline: optional("Written by", 120),
  organization_id: z
    .union([z.literal(""), z.uuid("Choose a supplier from the list")])
    .default("")
    .transform((value) => value || null),
  // The editor sends its blocks as JSON.
  body: z
    .string()
    .max(400000, "The text is too long")
    .default("[]")
    .transform((text, context) => {
      try {
        return JSON.parse(text) as unknown;
      } catch {
        context.addIssue("Reload the page and enter the text again");
        return z.NEVER;
      }
    })
    .pipe(articleBodySchema),
});

export const articleCategoriesSchema = z
  .array(z.uuid("Choose a category from the list"))
  .max(5, "Choose up to 5 categories");

export const articleActions = [
  "publish",
  "unpublish",
  "archive",
  "restore",
] as const;
