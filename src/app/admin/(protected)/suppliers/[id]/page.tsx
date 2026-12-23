import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/forms/action-form";
import { AuditHistory, getEmails } from "@/components/admin/audit-list";
import {
  SelectField,
  TextAreaField,
  TextField,
} from "@/components/forms/fields";
import { RecordLayout, Tabs } from "@/components/admin/workspace";
import { ReasonForm } from "@/components/admin/reason-form";
import { Application } from "@/components/admin/application";
import { SupplierFields } from "@/components/admin/supplier-fields";
import { buttonStyles } from "@/components/ui/button-styles";
import {
  formatDate,
  linkStyles,
  PageHeading,
  Panel,
  Status,
} from "@/components/ui/panels";
import {
  cancelOwnerInvite,
  inviteOwner,
  removeMember,
  setMember,
  setOrganizationStatus,
  updateOrganization,
} from "@/features/admin/actions";
import { requireAdmin } from "@/lib/auth/admin";
import { idSchema } from "@/lib/validation/admin";
import type { Database } from "@/types/database";

export const metadata = { title: "Supplier" };

const tabs = ["profile", "application", "listings", "requests", "people"];

const choices: Record<
  Database["public"]["Enums"]["organization_status"],
  { value: string; label: string }[]
> = {
  pending: [
    { value: "approve", label: "Approve" },
    { value: "request_changes", label: "Request changes" },
    { value: "reject", label: "Reject" },
  ],
  // The applicant is working on these.
  draft: [],
  changes_requested: [{ value: "reject", label: "Reject" }],
  rejected: [{ value: "approve", label: "Approve" }],
  approved: [{ value: "suspend", label: "Suspend" }],
  suspended: [{ value: "reactivate", label: "Reactivate" }],
};

export default async function AdminSupplierPage({
  params,
  searchParams,
}: PageProps<"/admin/suppliers/[id]">) {
  const { supabase } = await requireAdmin();
  const id = idSchema.safeParse((await params).id);
  if (!id.success) notFound();
  const asked = (await searchParams).tab;
  const tab = tabs.find((value) => value === asked) ?? "profile";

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
  const [details, files, links] = await Promise.all([
    supabase
      .from("organization_details")
      .select("*")
      .eq("organization_id", supplier.id)
      .maybeSingle(),
    supabase
      .from("organization_files")
      .select("*")
      .eq("organization_id", supplier.id)
      .order("created_at"),
    supabase
      .from("organization_links")
      .select("*")
      .eq("organization_id", supplier.id)
      .order("created_at"),
  ]);
  const itemError = details.error ?? files.error ?? links.error;
  if (itemError) throw itemError;
  const toReview = [...files.data!, ...links.data!].filter(
    (item) => item.wants_public && item.review_status === "pending",
  ).length;
  const { data: invite, error: inviteError } = await supabase
    .rpc("admin_owner_invite", { organization_id: supplier.id })
    .maybeSingle();
  if (inviteError) throw inviteError;
  const [listings, rfqs] = await Promise.all([
    supabase
      .from("listings")
      .select("id, title, status", { count: "exact" })
      .eq("organization_id", supplier.id)
      .order("updated_at", { ascending: false })
      .limit(20),
    supabase
      .from("rfqs")
      .select("id, reference, listing_title, status", { count: "exact" })
      .eq("organization_id", supplier.id)
      .order("created_at", { ascending: false })
      .limit(20),
  ]);
  if (listings.error) throw listings.error;
  if (rfqs.error) throw rfqs.error;
  const activity = [
    {
      value: "listings",
      title: "Listings",
      total: listings.count ?? 0,
      empty: "No listings yet.",
      all: `/admin/listings?supplier=${supplier.id}`,
      rows: listings.data.map(({ id, title, status }) => ({
        href: `/admin/listings/${id}`,
        name: title,
        status,
      })),
    },
    {
      value: "requests",
      title: "Quote requests",
      total: rfqs.count ?? 0,
      empty: "No quote requests yet.",
      all: `/admin/rfqs?supplier=${supplier.id}`,
      rows: rfqs.data.map(({ id, reference, listing_title, status }) => ({
        href: `/admin/rfqs/${id}`,
        name: `${reference}, ${listing_title}`,
        status,
      })),
    },
  ];
  const hasOwner = members.some(({ role }) => role === "owner");

  return (
    <>
      <PageHeading
        title={supplier.name}
        parent={{ href: "/admin/suppliers", label: "Suppliers" }}
        badge={<Status value={supplier.status} />}
      >
        <div className="flex flex-wrap gap-3">
          {supplier.status === "approved" && (
            <Link
              href={`/suppliers/${supplier.slug}`}
              className={buttonStyles("outline")}
            >
              View public page
            </Link>
          )}
          <Link
            href={`/admin/listings/new?supplier=${supplier.id}`}
            className={buttonStyles("machine")}
          >
            Add listing
          </Link>
        </div>
      </PageHeading>
      <Tabs
        label="Supplier"
        className="mb-5"
        tabs={[
          { value: "profile", label: "Profile", count: undefined },
          {
            value: "application",
            label: toReview > 0 ? "Application, to review" : "Application",
            count: toReview || undefined,
          },
          ...activity.map(({ value, title, total }) => ({
            value,
            label: title,
            count: total,
          })),
          { value: "people", label: "People", count: members.length },
        ].map(({ value, ...rest }) => ({
          ...rest,
          href: `/admin/suppliers/${supplier.id}${value === "profile" ? "" : `?tab=${value}`}`,
          isCurrent: value === tab,
        }))}
      />
      <RecordLayout
        aside={
          <>
            <Panel
              title="Status"
              intro="Suspending hides every listing of this supplier and stops its access to quote requests."
            >
              {supplier.approved_at && (
                <p className="mb-4">
                  First approved {formatDate(supplier.approved_at)} UTC
                </p>
              )}
              {supplier.status === "draft" && (
                <p>
                  The applicant has not submitted this company. There is nothing
                  to decide yet.
                </p>
              )}
              {supplier.status === "changes_requested" && (
                <p className="mb-4">
                  The applicant is making changes. You can approve the company
                  after they send it again.
                </p>
              )}
              {toReview > 0 && supplier.status === "pending" && (
                <p className="mb-4">
                  Approving the company does not make its {toReview} uploads or
                  links public. Decide on those in the Application tab.
                </p>
              )}
              {choices[supplier.status].length > 0 && (
                <ReasonForm
                  key={supplier.status}
                  action={setOrganizationStatus.bind(
                    null,
                    supplier.id,
                    supplier.updated_at,
                  )}
                  choiceLabel="Action"
                  choices={choices[supplier.status]}
                  submitLabel="Change status"
                  reasonHint="Recorded in the audit log and shown to the supplier"
                />
              )}
            </Panel>
            <Panel title="History">
              <AuditHistory
                supabase={supabase}
                entityType="organization"
                entityId={supplier.id}
              />
            </Panel>
          </>
        }
      >
        {tab === "profile" && (
          <Panel title="Company">
            <ActionForm
              action={updateOrganization.bind(null, supplier.id)}
              submitLabel="Save company"
            >
              <SupplierFields supplier={supplier} />
            </ActionForm>
          </Panel>
        )}
        {tab === "application" && (
          <Application
            supabase={supabase}
            supplier={supplier}
            details={details.data}
            files={files.data!}
            links={links.data!}
          />
        )}
        {activity
          .filter(({ value }) => value === tab)
          .map(({ title, total, empty, all, rows }) => (
            <Panel key={title} title={title}>
              {rows.length === 0 ? (
                <p>{empty}</p>
              ) : (
                <ul className="divide-y divide-line border-y border-line">
                  {rows.map(({ href, name, status }) => (
                    <li
                      key={href}
                      className="flex items-start justify-between gap-4 py-3"
                    >
                      <Link
                        href={href}
                        className={`${linkStyles} min-w-0 break-words`}
                      >
                        {name}
                      </Link>
                      <Status value={status} />
                    </li>
                  ))}
                </ul>
              )}
              {total > rows.length && (
                <p className="mt-4">
                  <Link href={all} className={linkStyles}>
                    See all {total}
                  </Link>
                </p>
              )}
            </Panel>
          ))}

        {tab === "people" && (
          <>
            {!hasOwner && supplier.status !== "suspended" && (
              <Panel
                title="Invite the owner"
                intro="This company has no owner yet. The person you invite takes it over with its listings, quote requests and history. You keep full access."
              >
                {invite && (
                  <p className="mb-4 break-words">
                    {new Date(invite.expires_at) > new Date()
                      ? `Open link for ${invite.email}, until ${formatDate(invite.expires_at)} UTC. A new link replaces it.`
                      : `The link for ${invite.email} has expired.`}
                  </p>
                )}
                <ActionForm
                  action={inviteOwner.bind(null, supplier.id)}
                  submitLabel="Make claim link"
                  pendingLabel="Making the link"
                  resetOnSuccess
                >
                  <TextField
                    name="email"
                    label="Owner's email"
                    type="email"
                    autoComplete="off"
                    required
                    maxLength={254}
                    hint="Only an account with this confirmed address can use the link"
                  />
                  <TextAreaField
                    name="reason"
                    label="Reason"
                    required
                    maxLength={2000}
                    hint="Recorded in the audit log"
                  />
                </ActionForm>
                {invite && (
                  <div className="mt-6">
                    <h3 className="mb-3 text-lg font-bold">Cancel the link</h3>
                    <ActionForm
                      action={cancelOwnerInvite.bind(null, supplier.id)}
                      submitLabel="Cancel link"
                      variant="outline"
                    >
                      <TextAreaField
                        name="reason"
                        label="Reason for cancelling"
                        required
                        maxLength={2000}
                      />
                    </ActionForm>
                  </div>
                )}
              </Panel>
            )}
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
          </>
        )}
      </RecordLayout>
    </>
  );
}
