import { notFound } from "next/navigation";
import { ActionForm } from "@/components/forms/action-form";
import { AuditHistory } from "@/components/admin/audit-list";
import { CategoryFields } from "@/components/admin/category-fields";
import { PageHeading, Panel } from "@/components/ui/panels";
import { saveCategory } from "@/features/admin/actions";
import { requireAdmin } from "@/lib/auth/admin";
import { idSchema } from "@/lib/validation/admin";

export const metadata = { title: "Category" };

export default async function AdminCategoryPage({
  params,
}: PageProps<"/admin/categories/[id]">) {
  const { supabase } = await requireAdmin();
  const id = idSchema.safeParse((await params).id);
  if (!id.success) notFound();

  const [category, parents] = await Promise.all([
    supabase.from("categories").select("*").eq("id", id.data).maybeSingle(),
    supabase
      .from("categories")
      .select("id, name")
      .is("parent_id", null)
      .order("sort_order"),
  ]);
  if (category.error) throw category.error;
  if (parents.error) throw parents.error;
  if (!category.data) notFound();

  return (
    <>
      <PageHeading
        title={category.data.name}
        parent={{ href: "/admin/categories", label: "Categories" }}
      />
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <Panel title="Details">
          <ActionForm
            action={saveCategory.bind(null, category.data.id)}
            submitLabel="Save category"
          >
            <CategoryFields category={category.data} parents={parents.data} />
          </ActionForm>
        </Panel>
        <Panel title="History">
          <AuditHistory
            supabase={supabase}
            entityType="category"
            entityId={category.data.id}
          />
        </Panel>
      </div>
    </>
  );
}
