import { ArticleFields, articleTabs } from "@/components/admin/article-fields";
import { ActionForm } from "@/components/forms/action-form";
import { EditorTabs } from "@/components/forms/editor-tabs";
import { PageHeading, Panel } from "@/components/ui/panels";
import { saveArticle } from "@/features/articles/actions";
import { requireAdmin } from "@/lib/auth/admin";

export const metadata = { title: "Add article" };

export default async function NewArticlePage() {
  const { supabase } = await requireAdmin();
  return (
    <div className="max-w-4xl">
      <PageHeading
        title="Add article"
        parent={{ href: "/admin/articles", label: "Articles" }}
      />
      <EditorTabs label="Article" tabs={[...articleTabs]}>
        <Panel
          title="Article"
          intro="Saved as a private draft. You can add a cover picture, preview and publish it on the next page."
        >
          <ActionForm
            action={saveArticle.bind(null, null)}
            submitLabel="Save draft"
          >
            <ArticleFields supabase={supabase} />
          </ActionForm>
        </Panel>
      </EditorTabs>
    </div>
  );
}
