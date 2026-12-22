import Link from "next/link";
import { notFound } from "next/navigation";
import { CompanyFields } from "@/components/account/company-fields";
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
  resubmitCompany,
  saveCompany,
  setMemberRole,
} from "@/features/suppliers/actions";
import { getMemberships, requireUser } from "@/lib/auth/session";

export const metadata = { title: "Company" };

export default async function CompanyPage({
  params,
}: PageProps<"/supplier/company/[id]">) {
  const { id } = await params;
  const { supabase, user } = await requireUser("/supplier/dashboard");
  const membership = (await getMemberships()).find(
    (company) => company.id === id,
  );
  if (!membership) notFound();
  const canManage =
    membership.role === "owner" && membership.status !== "suspended";

  const [company, decision, people, invitations] = await Promise.all([
    supabase
      .from("organizations")
      .select("name, summary, city, province, status")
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
  ]);
  const error =
    company.error ?? decision.error ?? people.error ?? invitations.error;
  if (error) throw error;
  const isApproved = company.data!.status === "approved";

  return (
    <>
      <PageHeading title={company.data!.name}>
        <Status value={company.data!.status} />
      </PageHeading>
      <div className="grid max-w-3xl gap-6">
        <p>
          <Link href="/supplier/dashboard" className={linkStyles}>
            Back to Selling
          </Link>
        </p>
        {["rejected", "suspended"].includes(company.data!.status) &&
          decision.data && (
            <Panel title="Message from the administrator">
              <p className="break-words whitespace-pre-line">
                {decision.data.reason}
              </p>
              {company.data!.status === "rejected" && canManage && (
                <div className="mt-4">
                  <p className="mb-3 text-ink-soft">
                    Save your changes below first, then send the company again.
                  </p>
                  <ActionForm
                    action={resubmitCompany.bind(null, id)}
                    submitLabel="Send for review again"
                  />
                </div>
              )}
            </Panel>
          )}
        <Panel title="Company profile">
          {canManage ? (
            <ActionForm
              action={saveCompany.bind(null, id)}
              submitLabel="Save company"
            >
              <CompanyFields
                company={company.data!}
                isNameLocked={isApproved}
              />
            </ActionForm>
          ) : (
            <p className="break-words whitespace-pre-line">
              {company.data!.summary || "No summary yet."}
            </p>
          )}
        </Panel>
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
      </div>
    </>
  );
}
