import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArticleFields,
  articleTabs,
  articleTabValues,
} from "@/components/admin/article-fields";
import { AuditHistory } from "@/components/admin/audit-list";
import { RecordLayout } from "@/components/admin/workspace";
import { ActionForm } from "@/components/forms/action-form";
import { EditorTabs, TabGroup, TabPanel } from "@/components/forms/editor-tabs";
import { TextField } from "@/components/forms/fields";
import { ListingPicture } from "@/components/listings/listing-picture";
import { buttonStyles } from "@/components/ui/button-styles";
import { PageHeading, Panel, Status } from "@/components/ui/panels";
import {
  removeArticleCover,
  saveArticle,
  setArticleCover,
  setArticleStatus,
} from "@/features/articles/actions";
import { requireAdmin } from "@/lib/auth/admin";
import { signedFiles } from "@/lib/stored-files";
import { idSchema } from "@/lib/validation/admin";

export const metadata = { title: "Article" };

export default async function AdminArticlePage({
  params,
  searchParams,
}: PageProps<"/admin/articles/[id]">) {
  const { supabase } = await requireAdmin();
  const id = idSchema.safeParse((await params).id);
  if (!id.success) notFound();
  const { tab } = await searchParams;
  const { data: article, error } = await supabase
    .from("articles")
    .select("*, article_categories(category_id)")
    .eq("id", id.data)
    .maybeSingle();
  if (error) throw error;
  if (!article) notFound();
  const { status, cover_path: cover } = article;
  const coverUrl =
    cover &&
    (await signedFiles(supabase, [cover], "article-images")).get(cover);
  const isPublic = status === "published";

  return (
    <>
      <PageHeading
        title={article.title}
        parent={{ href: "/admin/articles", label: "Articles" }}
        badge={<Status value={status} />}
      >
        <Link
          href={
            isPublic
              ? `/insights/${article.slug}`
              : `/admin/articles/${article.id}/preview`
          }
          className={buttonStyles("outline")}
        >
          {isPublic ? "View public page" : "Preview"}
        </Link>
      </PageHeading>
      <RecordLayout
        aside={
          <>
            <Panel title="Status">
              <p className="mb-4">
                {
                  {
                    draft:
                      "A private draft. Save your changes before you publish.",
                    published: "Public. Changes you save are visible at once.",
                    archived: "Put away. Restore it to edit and publish again.",
                  }[status]
                }
              </p>
              <div className="flex flex-wrap items-start gap-3">
                {status === "draft" && (
                  <ActionForm
                    key="publish"
                    action={setArticleStatus.bind(null, article.id, "publish")}
                    submitLabel="Publish"
                    confirmMessage="Publish the saved version of this article?"
                  />
                )}
                {isPublic && (
                  <ActionForm
                    key="unpublish"
                    action={setArticleStatus.bind(
                      null,
                      article.id,
                      "unpublish",
                    )}
                    submitLabel="Unpublish"
                    variant="outline"
                    confirmMessage="Take this article off the public site?"
                  />
                )}
                {status === "archived" ? (
                  <ActionForm
                    key="restore"
                    action={setArticleStatus.bind(null, article.id, "restore")}
                    submitLabel="Restore as draft"
                    variant="outline"
                  />
                ) : (
                  <ActionForm
                    key="archive"
                    action={setArticleStatus.bind(null, article.id, "archive")}
                    submitLabel="Archive"
                    variant="outline"
                    confirmMessage="Archive this article? It is no longer public then."
                  />
                )}
              </div>
            </Panel>
            <Panel title="History">
              <AuditHistory
                supabase={supabase}
                entityType="article"
                entityId={article.id}
              />
            </Panel>
          </>
        }
      >
        <EditorTabs
          label="Article"
          initial={typeof tab === "string" ? tab : undefined}
          tabs={[...articleTabs, { value: "cover", label: "Cover picture" }]}
        >
          <TabGroup values={articleTabValues}>
            <Panel title="Article">
              <ActionForm
                action={saveArticle.bind(null, article.id)}
                submitLabel="Save article"
              >
                <ArticleFields supabase={supabase} article={article} />
              </ActionForm>
            </Panel>
          </TabGroup>
          <TabPanel value="cover">
            <Panel
              title="Cover picture"
              intro="Optional. Shown above the text, in lists and when someone shares the article. Use a picture you may publish."
            >
              {coverUrl && (
                <div className="mb-5 grid justify-items-start gap-3">
                  <div className="relative aspect-[3/2] w-full max-w-md bg-drawing">
                    <ListingPicture
                      image={{ src: coverUrl, alt: article.cover_alt ?? "" }}
                      sizes="28rem"
                    />
                  </div>
                  <ActionForm
                    action={removeArticleCover.bind(null, article.id)}
                    submitLabel="Remove picture"
                    variant="outline"
                    confirmMessage="Remove this picture?"
                  />
                </div>
              )}
              <ActionForm
                action={setArticleCover.bind(null, article.id)}
                submitLabel="Save cover"
                pendingLabel="Uploading"
              >
                <TextField
                  name="file"
                  label={cover ? "Another picture" : "Picture"}
                  type="file"
                  required={!cover}
                  accept="image/jpeg,image/png,image/webp"
                  hint="JPEG, PNG or WebP, up to 10 MB. Wide pictures work best"
                />
                <TextField
                  name="cover_alt"
                  label="Picture description"
                  required
                  maxLength={300}
                  defaultValue={article.cover_alt ?? ""}
                  hint="What the picture shows, for people who cannot see it"
                />
              </ActionForm>
            </Panel>
          </TabPanel>
        </EditorTabs>
      </RecordLayout>
    </>
  );
}
