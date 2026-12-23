import { ActionForm } from "@/components/forms/action-form";
import { SupplierFields } from "@/components/admin/supplier-fields";
import { PageHeading, Panel } from "@/components/ui/panels";
import { createOrganization } from "@/features/admin/actions";
import { requireAdmin } from "@/lib/auth/admin";

export const metadata = { title: "Add supplier" };

export default async function NewSupplierPage() {
  await requireAdmin();

  return (
    <div className="max-w-3xl">
      <PageHeading
        title="Add supplier"
        parent={{ href: "/admin/suppliers", label: "Suppliers" }}
      />
      <Panel
        title="Company"
        intro="The company starts as pending. Approve it on the next page when you have checked it."
      >
        <ActionForm action={createOrganization} submitLabel="Add supplier">
          <SupplierFields />
        </ActionForm>
      </Panel>
    </div>
  );
}
