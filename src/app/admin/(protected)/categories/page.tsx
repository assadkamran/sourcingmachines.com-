import Link from "next/link";
import { ListCard } from "@/components/admin/workspace";
import { buttonStyles } from "@/components/ui/button-styles";
import { linkStyles, PageHeading, Table } from "@/components/ui/panels";
import { requireAdmin } from "@/lib/auth/admin";

export const metadata = { title: "Categories" };

export default async function AdminCategoriesPage() {
  const { supabase } = await requireAdmin();
  const { data: categories, error } = await supabase
    .from("categories")
    .select("id, name, slug, parent_id, is_active, listings(count)")
    .order("sort_order")
    .order("name");
  if (error) throw error;
  const rows = categories
    .filter(({ parent_id }) => !parent_id)
    .flatMap((parent) => [
      parent,
      ...categories.filter(({ parent_id }) => parent_id === parent.id),
    ]);

  return (
    <>
      <PageHeading title="Categories">
        <Link href="/admin/categories/new" className={buttonStyles("machine")}>
          Add category
        </Link>
      </PageHeading>
      <ListCard>
        <Table
          label="Categories"
          columns={["Category", "Web address", "Own listings", "Visible"]}
          isEmpty={rows.length === 0}
          emptyText="No categories yet."
        >
          {rows.map(({ id, name, slug, parent_id, is_active, listings }) => (
            <tr key={id} className={parent_id ? "" : "bg-shop"}>
              <td className={parent_id ? "pl-10!" : ""}>
                <Link href={`/admin/categories/${id}`} className={linkStyles}>
                  {name}
                </Link>
              </td>
              <td className="text-ink-soft">{slug}</td>
              <td>{listings[0]?.count ?? 0}</td>
              <td>{is_active ? "Yes" : "No"}</td>
            </tr>
          ))}
        </Table>
      </ListCard>
    </>
  );
}
