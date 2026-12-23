import type { SupabaseClient } from "@supabase/supabase-js";
import { SeoFields } from "@/components/admin/seo-fields";
import { ArticleEditor } from "@/components/articles/article-editor";
import { TabPanel } from "@/components/forms/editor-tabs";
import {
  SelectField,
  TextAreaField,
  TextField,
} from "@/components/forms/fields";
import { readBody } from "@/features/articles/queries";
import { siteName } from "@/lib/seo";
import type { Database } from "@/types/database";

export const articleTabs = [
  { value: "text", label: "Text" },
  { value: "details", label: "Details" },
  { value: "search", label: "Search engines" },
] as const;
export const articleTabValues = articleTabs.map(({ value }) => value);

export async function ArticleFields({
  supabase,
  article,
}: {
  supabase: SupabaseClient<Database>;
  article?: Database["public"]["Tables"]["articles"]["Row"] & {
    article_categories: { category_id: string }[];
  };
}) {
  const [categories, suppliers] = await Promise.all([
    supabase
      .from("categories")
      .select("id, name, parent_id, is_active")
      .order("sort_order")
      .order("name"),
    supabase
      .from("organizations")
      .select("id, name, status")
      .in("status", ["approved", "suspended"])
      .order("name"),
  ]);
  if (categories.error ?? suppliers.error)
    throw categories.error ?? suppliers.error;
  const all = categories.data!;
  const chosen = new Set(
    article?.article_categories.map(({ category_id }) => category_id),
  );
  // Subcategories follow their main category.
  const ordered = all
    .filter(({ parent_id }) => !parent_id)
    .flatMap((parent) => [
      parent,
      ...all.filter(({ parent_id }) => parent_id === parent.id),
    ]);

  return (
    <>
      <TabPanel value="text">
        <div className="grid gap-4">
          <TextField
            name="title"
            label="Title"
            required
            minLength={3}
            maxLength={160}
            defaultValue={article?.title}
          />
          <TextAreaField
            name="excerpt"
            label="Summary"
            rows={3}
            maxLength={400}
            defaultValue={article?.excerpt}
            hint="One or two sentences. Shown above the text and in lists. Needed to publish"
          />
          <ArticleEditor
            name="body"
            label="Text"
            defaultValue={readBody(article?.body ?? [])}
          />
        </div>
      </TabPanel>
      <TabPanel value="details">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            name="byline"
            label="Written by"
            maxLength={120}
            defaultValue={article?.byline ?? ""}
            hint={`The name of a real person. Leave empty to show ${siteName}`}
          />
          <SelectField
            name="organization_id"
            label="About a supplier"
            defaultValue={article?.organization_id ?? ""}
            hint="Links to the supplier, and tells its followers when the article is first published"
          >
            <option value="">None</option>
            {suppliers.data!.map(({ id, name, status }) => (
              <option key={id} value={id}>
                {status === "approved" ? name : `${name} (${status})`}
              </option>
            ))}
          </SelectField>
          <TextField
            name="slug"
            label="Web address"
            maxLength={80}
            defaultValue={article?.slug}
            hint={
              article
                ? "The end of /insights/… Old addresses of published articles keep working"
                : "Leave empty to create it from the title"
            }
            className="sm:col-span-2"
          />
          <fieldset className="min-w-0 sm:col-span-2">
            <legend className="font-semibold">Categories, up to 5</legend>
            <p className="mb-2 text-sm text-ink-soft">
              The article links to them, and they link to the article.
            </p>
            <div className="columns-1 gap-6 sm:columns-2">
              {ordered.map((category) => (
                <label
                  key={category.id}
                  className={`flex min-h-9 break-inside-avoid items-center gap-3 ${category.parent_id ? "pl-6" : "font-semibold"}`}
                >
                  <input
                    type="checkbox"
                    name="category_ids"
                    value={category.id}
                    defaultChecked={chosen.has(category.id)}
                    className="size-5 shrink-0"
                  />
                  {category.name}
                  {!category.is_active && " (inactive)"}
                </label>
              ))}
            </div>
          </fieldset>
        </div>
      </TabPanel>
      <TabPanel value="search">
        <SeoFields
          title={article?.title ?? ""}
          description={article?.excerpt ?? ""}
          path={`/insights/${article?.slug ?? "…"}`}
          defaultTitle={article?.seo_title}
          defaultDescription={article?.seo_description}
        />
      </TabPanel>
    </>
  );
}
