import { ActionForm } from "@/components/forms/action-form";
import { CategoryFields } from "@/components/admin/category-fields";
import { PageHeading, Panel } from "@/components/ui/panels";
import { saveCategory } from "@/features/admin/actions";
import { requireAdmin } from "@/lib/auth/admin";

export const metadata = { title: "Add category" };

export default async function NewCategoryPage() {
  const { supabase } = await requireAdmin();
  const { data: parents, error } = await supabase
    .from("categories")
    .select("id, name")
    .is("parent_id", null)
    .order("sort_order");
  if (error) throw error;

  return (
    <div className="max-w-3xl">
      <PageHeading
        title="Add category"
        parent={{ href: "/admin/categories", label: "Categories" }}
      />
      <Panel
        title="Category"
        intro="Categories cannot be deleted because listings may use them. Turn off Active to hide one."
      >
        <ActionForm
          action={saveCategory.bind(null, null)}
          submitLabel="Add category"
          resetOnSuccess
        >
          <CategoryFields parents={parents} />
        </ActionForm>
      </Panel>
    </div>
  );
}
