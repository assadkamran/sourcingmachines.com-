import { notFound } from "next/navigation";
import { ActionForm } from "@/components/forms/action-form";
import { AuditHistory, getEmails } from "@/components/admin/audit-list";
import {
  SelectField,
  TextAreaField,
  TextField,
} from "@/components/forms/fields";
import { ReasonForm } from "@/components/admin/reason-form";
import { SupplierFields } from "@/components/admin/supplier-fields";
import { PageHeading, Panel, Status } from "@/components/ui/panels";
import {
  removeMember,
  setMember,
  setOrganizationStatus,
  updateOrganization,
} from "@/features/admin/actions";
import { requireAdmin } from "@/lib/auth/admin";
import { idSchema } from "@/lib/validation/admin";
import type { Database } from "@/types/database";

export const metadata = { title: "Supplier" };

const choices: Record<
  Database["public"]["Enums"]["organization_status"],
  { value: string; label: string }[]
> = {
  pending: [
    { value: "approve", label: "Approve" },
    { value: "reject", label: "Reject" },
  ],
  rejected: [{ value: "approve", label: "Approve" }],
  approved: [{ value: "suspend", label: "Suspend" }],
  suspended: [{ value: "reactivate", label: "Reactivate" }],
};

export default async function AdminSupplierPage({
  params,
}: PageProps<"/admin/suppliers/[id]">) {
  const { supabase } = await requireAdmin();
  const id = idSchema.safeParse((await params).id);
  if (!id.success) notFound();

  const { data: supplier, error } = await supabase
    .from("organizations")
    .select("*, organization_members(user_id, role, profiles(full_name))")
    .eq("id", id.data)
    .maybeSingle();
  if (error) throw error;
  if (!supplier) notFound();
  const members = supplier.organization_members;
  const emails = await getEmails(
    supabase,
    members.map(({ user_id }) => user_id),
  );

  return (
    <>
      <PageHeading title={supplier.name}>
        <Status value={supplier.status} />
      </PageHeading>
      <div className="grid items-start gap-6 lg:grid-cols-[1.6fr_1fr]">
        <div className="grid gap-6">
          <Panel title="Company">
            <ActionForm
              action={updateOrganization.bind(null, supplier.id)}
              submitLabel="Save company"
            >
              <SupplierFields supplier={supplier} />
            </ActionForm>
          </Panel>
          <Panel
            title="Members"
            intro="Members manage this company's listings and quote requests. Owners also manage the company profile."
          >
            {members.length === 0 ? (
              <p>No members yet.</p>
            ) : (
              <ul className="divide-y divide-line border-y border-line">
                {members.map(({ user_id, role, profiles }) => (
                  <li
                    key={user_id}
                    className="flex flex-wrap justify-between gap-2 py-3"
                  >
                    <span className="break-all">
                      {profiles.full_name && `${profiles.full_name}, `}
                      {emails.get(user_id) ?? user_id}
                    </span>
                    <span className="font-semibold capitalize">{role}</span>
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-6 grid gap-8 sm:grid-cols-2">
              <div>
                <h3 className="mb-3 text-lg font-bold">Add or change role</h3>
                <ActionForm
                  action={setMember.bind(null, supplier.id)}
                  submitLabel="Save membership"
                  variant="outline"
                  resetOnSuccess
                >
                  <TextField
                    name="email"
                    label="Account email"
                    type="email"
                    autoComplete="off"
                    required
                    hint="The person must already have an account"
                  />
                  <SelectField name="role" label="Role" defaultValue="member">
                    <option value="member">Member</option>
                    <option value="owner">Owner</option>
                  </SelectField>
                  <TextAreaField
                    name="reason"
                    label="Reason"
                    required
                    maxLength={2000}
                  />
                </ActionForm>
              </div>
              {members.length > 0 && (
                <div>
                  <h3 className="mb-3 text-lg font-bold">Remove a member</h3>
                  <ReasonForm
                    action={removeMember.bind(null, supplier.id)}
                    choiceLabel="Member"
                    choices={members.map(({ user_id }) => ({
                      value: user_id,
                      label: emails.get(user_id) ?? user_id,
                    }))}
                    submitLabel="Remove member"
                    reasonHint="Recorded in the audit log"
                    confirmMessage="Remove this member's access to the company?"
                  />
                </div>
              )}
            </div>
          </Panel>
        </div>
        <div className="grid gap-6">
          <Panel
            title="Status"
            intro="Suspending hides every listing of this supplier and stops its access to quote requests."
          >
            <ReasonForm
              key={supplier.status}
              action={setOrganizationStatus.bind(null, supplier.id)}
              choiceLabel="Action"
              choices={choices[supplier.status]}
              submitLabel="Change status"
              reasonHint="Recorded in the audit log and shown to the supplier"
            />
          </Panel>
          <Panel title="History">
            <AuditHistory
              supabase={supabase}
              entityType="organization"
              entityId={supplier.id}
            />
          </Panel>
        </div>
      </div>
    </>
  );
}
