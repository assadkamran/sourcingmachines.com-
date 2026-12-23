import { ReasonForm } from "@/components/admin/reason-form";
import { PageHeading, Panel } from "@/components/ui/panels";
import { setLicenseRule } from "@/features/admin/actions";
import { requireAdmin } from "@/lib/auth/admin";

export const metadata = { title: "Application settings" };

export default async function SupplierSettingsPage() {
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase
    .from("supplier_settings")
    .select("license_required")
    .single();
  if (error) throw error;

  return (
    <div className="max-w-3xl">
      <PageHeading
        title="Application settings"
        parent={{ href: "/admin/suppliers", label: "Suppliers" }}
      />
      <Panel
        title="Business license"
        intro="Applies to applications that are started after the change. Those already started keep the earlier rule."
      >
        <p className="mb-4">
          Now:{" "}
          <strong className="font-semibold">
            {data.license_required
              ? "a business license is required"
              : "a business license is optional"}
          </strong>
        </p>
        <ReasonForm
          key={String(data.license_required)}
          action={setLicenseRule}
          choiceLabel="Change to"
          choices={[
            data.license_required
              ? { value: "optional", label: "Optional" }
              : { value: "required", label: "Required" },
          ]}
          submitLabel="Save setting"
          reasonHint="Recorded in the audit log"
        />
      </Panel>
    </div>
  );
}
