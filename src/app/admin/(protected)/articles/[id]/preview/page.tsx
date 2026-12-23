import Link from "next/link";
import { notFound } from "next/navigation";
import { ArticleView } from "@/components/articles/article-view";
import { linkStyles } from "@/components/ui/panels";
import { readBody } from "@/features/articles/queries";
import { requireAdmin } from "@/lib/auth/admin";
import { signedFiles } from "@/lib/stored-files";
import { idSchema } from "@/lib/validation/admin";

export const metadata = { title: "Preview" };

export default async function ArticlePreviewPage({
  params,
}: PageProps<"/admin/articles/[id]/preview">) {
  const { supabase } = await requireAdmin();
  const id = idSchema.safeParse((await params).id);
  if (!id.success) notFound();
  const { data, error } = await supabase
    .from("articles")
    .select(
      "*, organizations(slug, name), article_categories(categories(slug, name))",
    )
    .eq("id", id.data)
    .maybeSingle();
  if (error) throw error;
  if (!data) notFound();
  const src =
    data.cover_path &&
    (await signedFiles(supabase, [data.cover_path], "article-images")).get(
      data.cover_path,
    );

  return (
    <>
      <p className="mb-5 border-l-4 border-signal bg-white px-4 py-3">
        <strong className="font-semibold">Preview</strong> of the saved version.{" "}
        <Link href={`/admin/articles/${data.id}`} className={linkStyles}>
          Back to editing
        </Link>
      </p>
      <div className="rounded-plate border border-line bg-white">
        <ArticleView
          article={{
            id: data.id,
            slug: data.slug,
            title: data.title,
            excerpt: data.excerpt,
            cover: src ? { src, alt: data.cover_alt ?? "" } : null,
            publishedAt: data.published_at,
            updatedAt: data.updated_at,
            body: readBody(data.body),
            byline: data.byline,
            seoTitle: data.seo_title,
            seoDescription: data.seo_description,
            supplier: data.organizations,
            categories: data.article_categories.map(
              ({ categories }) => categories,
            ),
          }}
        />
      </div>
    </>
  );
}
