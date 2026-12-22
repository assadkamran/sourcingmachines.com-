import Link from "next/link";
import { ActionForm } from "@/components/forms/action-form";
import { CategoryFields } from "@/components/admin/category-fields";
import { linkStyles, PageHeading, Panel } from "@/components/ui/panels";
import { saveCategory } from "@/features/admin/actions";
import { requireAdmin } from "@/lib/auth/admin";

export const metadata = { title: "Categories" };

export default async function AdminCategoriesPage() {
  const { supabase } = await requireAdmin();
  const { data: categories, error } = await supabase
    .from("categories")
    .select("id, name, parent_id, is_active")
    .order("sort_order")
    .order("name");
  if (error) throw error;
  const parents = categories.filter(({ parent_id }) => !parent_id);
  const item = ({ id, name, is_active }: (typeof categories)[number]) => (
    <>
      <Link href={`/admin/categories/${id}`} className={linkStyles}>
        {name}
      </Link>
      {!is_active && <span className="text-ink-soft"> (inactive)</span>}
    </>
  );

  return (
    <>
      <PageHeading title="Categories" />
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Panel title="All categories">
          <ul className="divide-y divide-line">
            {parents.map((parent) => (
              <li key={parent.id} className="py-3 text-lg">
                {item(parent)}
                <ul className="mt-1 ml-5 grid gap-1 text-base">
                  {categories
                    .filter(({ parent_id }) => parent_id === parent.id)
                    .map((child) => (
                      <li key={child.id}>{item(child)}</li>
                    ))}
                </ul>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel
          title="Add a category"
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
    </>
  );
}
