import Link from "next/link";
import { MarkRead } from "@/components/notifications/read";
import { notFound } from "next/navigation";
import { CompanyFacts } from "@/components/suppliers/company-facts";
import { buttonStyles } from "@/components/ui/button-styles";
import { CompanyFields } from "@/components/account/company-fields";
import {
  CompanyFiles,
  CompanyLinks,
} from "@/components/suppliers/company-items";
import { EditorTabs, TabPanel } from "@/components/forms/editor-tabs";
import { ActionForm } from "@/components/forms/action-form";
import { SelectField, TextField } from "@/components/forms/fields";
import {
  formatDate,
  linkStyles,
  PageHeading,
  Panel,
  Status,
} from "@/components/ui/panels";
import {
  cancelInvitation,
  inviteMember,
  leaveCompany,
  removeMember,
  setMemberRole,
} from "@/features/suppliers/actions";
import {
  saveCompany,
  submitCompany,
  withdrawCompany,
} from "@/features/suppliers/company-actions";
import { signedFiles } from "@/lib/stored-files";
import { getMemberships, requireUser } from "@/lib/auth/session";

export const metadata = { title: "Company" };

const explanations = {
  draft:
    "This draft is private. Only owners of this company and administrators can see it.",
  pending:
    "An administrator is reviewing this company. It is private and locked until then.",
  changes_requested:
    "An administrator asked for changes. Read the message, make them and send the company again.",
  approved: "This company is public. You can add machinery.",
  rejected:
    "This company was not approved. Read the message. You can make changes and send it again.",
  suspended:
    "This company is suspended, so it is hidden and cannot be changed.",
};

export default async function CompanyPage({
  params,
  searchParams,
}: PageProps<"/supplier/company/[id]">) {
  const { id } = await params;
  const { supabase, user } = await requireUser("/supplier/dashboard");
  const membership = (await getMemberships()).find(
    (company) => company.id === id,
  );
  if (!membership) notFound();
  const isOwner = membership.role === "owner";
  const canManage = isOwner && membership.status !== "suspended";
  const canEdit = canManage && membership.status !== "pending";
  const { tab } = await searchParams;

  const [company, decision, people, invitations, details, files, links, gaps] =
    await Promise.all([
      supabase
        .from("organizations")
        .select("name, slug, summary, city, province, country_code, status")
        .eq("id", id)
        .single(),
      supabase
        .from("moderation_decisions")
        .select("decision, reason, created_at")
        .eq("organization_id", id)
        .is("listing_id", null)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase.rpc("company_people", { organization_id: id }),
      // Row level security returns none of these to a member.
      supabase
        .from("organization_invitations")
        .select("id, email, role, expires_at")
        .eq("organization_id", id)
        .order("created_at"),
      // These three as well.
      supabase
        .from("organization_details")
        .select("*")
        .eq("organization_id", id)
        .maybeSingle(),
      supabase
        .from("organization_files")
        .select("*")
        .eq("organization_id", id)
        .order("created_at"),
      supabase
        .from("organization_links")
        .select("*")
        .eq("organization_id", id)
        .order("created_at"),
      isOwner
        ? supabase.rpc("company_gaps", { organization_id: id })
        : { data: [], error: null },
    ]);
  const error =
    company.error ??
    decision.error ??
    people.error ??
    invitations.error ??
    details.error ??
    files.error ??
    links.error ??
    gaps.error;
  if (error) throw error;
  const { status } = company.data!;
  const isApproved = status === "approved";
  const canSubmit =
    canManage && ["draft", "changes_requested", "rejected"].includes(status);
  const urls = await signedFiles(
    supabase,
    files.data!.map(({ path }) => path),
  );

  const peoplePanels = (
    <>
      <Panel
        title="People"
        intro="Owners manage the company and its people. Members work with its listings and quote requests."
      >
        <ul className="divide-y divide-line">
          {people.data!.map((person) => (
            <li key={person.user_id} className="py-4 first:pt-0">
              <p className="break-words">
                <strong className="font-semibold">
                  {person.full_name ?? "Name not given"}
                </strong>
                {person.user_id === user.id && " (you)"}, {person.member_role}
              </p>
              {person.email && (
                <p className="break-words text-ink-soft">{person.email}</p>
              )}
              {canManage && person.user_id !== user.id && (
                <div className="mt-3 flex flex-wrap gap-4">
                  <ActionForm
                    action={setMemberRole.bind(
                      null,
                      id,
                      person.user_id,
                      person.member_role === "owner" ? "member" : "owner",
                    )}
                    submitLabel={
                      person.member_role === "owner"
                        ? "Make member"
                        : "Make owner"
                    }
                    variant="outline"
                  />
                  <ActionForm
                    action={removeMember.bind(null, id, person.user_id)}
                    submitLabel="Remove"
                    variant="outline"
                    confirmMessage="Remove this person from the company?"
                  />
                </div>
              )}
            </li>
          ))}
        </ul>
        <div className="mt-4 border-t border-line pt-4">
          <ActionForm
            action={leaveCompany.bind(null, id)}
            submitLabel="Leave company"
            variant="outline"
            confirmMessage="Leave this company? You will lose access to its listings and quote requests."
          />
        </div>
      </Panel>
      {canManage && (
        <Panel
          title="Invite someone"
          intro="They sign in, or create an account, with this email address and accept the invitation there. We do not send an email, so tell them yourself."
        >
          <ActionForm
            action={inviteMember.bind(null, id)}
            submitLabel="Invite"
            resetOnSuccess
          >
            <TextField
              name="email"
              label="Email"
              type="email"
              autoComplete="off"
              required
              maxLength={254}
            />
            <SelectField name="role" label="Role" defaultValue="member">
              <option value="member">Member</option>
              <option value="owner">Owner</option>
            </SelectField>
          </ActionForm>
          {invitations.data!.length > 0 && (
            <>
              <h3 className="mt-6 font-semibold">Waiting for an answer</h3>
              <ul className="mt-2 divide-y divide-line">
                {invitations.data!.map((invitation) => (
                  <li key={invitation.id} className="py-4">
                    <p className="mb-3 break-words">
                      {invitation.email}, {invitation.role}, open until{" "}
                      {formatDate(invitation.expires_at)} UTC
                    </p>
                    <ActionForm
                      action={cancelInvitation.bind(null, id, invitation.id)}
                      submitLabel="Cancel invitation"
                      variant="outline"
                    />
                  </li>
                ))}
              </ul>
            </>
          )}
        </Panel>
      )}
    </>
  );

  return (
    <>
      <MarkRead record={id} side="supplier" />
      <PageHeading title={company.data!.name}>
        <Status value={company.data!.status} />
      </PageHeading>
      <div className="grid max-w-3xl gap-6">
        <p>
          <Link href="/supplier/dashboard" className={linkStyles}>
            Back to Selling
          </Link>
        </p>
        <Panel title="Status">
          <p>{explanations[status]}</p>
          {["changes_requested", "rejected", "suspended"].includes(status) &&
            decision.data && (
              <div className="mt-4 border-l-4 border-signal bg-drawing px-4 py-3">
                <p className="font-semibold">
                  Message from the administrator,{" "}
                  {formatDate(decision.data.created_at)} UTC
                </p>
                <p className="mt-1 break-words whitespace-pre-line">
                  {decision.data.reason}
                </p>
              </div>
            )}
          {canSubmit && gaps.data!.length > 0 && (
            <div className="mt-4">
              <p className="font-semibold">Still needed before review:</p>
              <ul className="mt-1 list-disc pl-5">
                {gaps.data!.map((gap) => (
                  <li key={gap}>{gap}</li>
                ))}
              </ul>
            </div>
          )}
          {isOwner && (
            <div className="mt-4 flex flex-wrap items-start gap-3">
              {canSubmit && gaps.data!.length === 0 && (
                <ActionForm
                  key="submit"
                  action={submitCompany.bind(null, id)}
                  submitLabel="Submit for review"
                  pendingLabel="Sending"
                  confirmMessage="Send the saved details for review? You cannot change them while they are being reviewed."
                />
              )}
              {canManage && status === "pending" && (
                <ActionForm
                  key="withdraw"
                  action={withdrawCompany.bind(null, id)}
                  submitLabel="Withdraw to draft"
                  variant="outline"
                />
              )}
              <Link
                href={
                  isApproved
                    ? `/suppliers/${company.data!.slug}`
                    : `/supplier/company/${id}/preview`
                }
                className={buttonStyles("outline")}
              >
                {isApproved ? "View public page" : "Preview public page"}
              </Link>
            </div>
          )}
        </Panel>
        {isOwner ? (
          <EditorTabs
            label="Company"
            initial={typeof tab === "string" ? tab : undefined}
            tabs={[
              { value: "details", label: "Details" },
              {
                value: "files",
                label: "Photos & documents",
                count: files.data!.length,
              },
              { value: "links", label: "Links", count: links.data!.length },
              { value: "people", label: "People", count: people.data!.length },
            ]}
          >
            <TabPanel value="details">
              <Panel title="Company details">
                {canEdit ? (
                  <ActionForm
                    action={saveCompany.bind(null, id)}
                    submitLabel={isApproved ? "Save company" : "Save draft"}
                    submitAlsoLabel={
                      canSubmit ? "Save and submit for review" : undefined
                    }
                    variant={canSubmit ? "outline" : "machine"}
                  >
                    <CompanyFields
                      email={user.email ?? ""}
                      company={company.data!}
                      details={details.data}
                      isApproved={isApproved}
                    />
                  </ActionForm>
                ) : (
                  <CompanyFacts
                    company={company.data!}
                    details={details.data}
                  />
                )}
              </Panel>
            </TabPanel>
            <TabPanel value="files">
              <div className="grid gap-6">
                <CompanyFiles
                  companyId={id}
                  files={files.data!}
                  urls={urls}
                  canEdit={canEdit}
                  isLicenseRequired={details.data?.license_required ?? false}
                />
              </div>
            </TabPanel>
            <TabPanel value="links">
              <CompanyLinks
                companyId={id}
                links={links.data!}
                canEdit={canEdit}
              />
            </TabPanel>
            <TabPanel value="people">
              <div className="grid gap-6">{peoplePanels}</div>
            </TabPanel>
          </EditorTabs>
        ) : (
          <>
            <Panel title="Company profile">
              <p className="break-words whitespace-pre-line">
                {company.data!.summary || "No description yet."}
              </p>
            </Panel>
            {peoplePanels}
          </>
        )}
      </div>
    </>
  );
}
