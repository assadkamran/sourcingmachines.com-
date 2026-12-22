import { ActionForm } from "@/components/forms/action-form";
import { formatDate, Panel } from "@/components/ui/panels";
import { answerInvitation } from "@/features/suppliers/actions";
import { requireUser } from "@/lib/auth/session";

// Company invitations for the signed-in person's confirmed address.
export async function Invitations() {
  const { supabase } = await requireUser();
  const { data, error } = await supabase.rpc("my_invitations");
  if (error) throw error;
  return data.map((invitation) => (
    <Panel
      key={invitation.id}
      title={`Invitation from ${invitation.company_name}`}
      intro={`You are invited to join as ${invitation.member_role === "owner" ? "an owner" : "a member"}. Accept only if you work with this company. Open until ${formatDate(invitation.expires_at)} UTC.`}
    >
      <div className="flex flex-wrap gap-4">
        <ActionForm
          action={answerInvitation.bind(null, invitation.id, true)}
          submitLabel="Accept"
        />
        <ActionForm
          action={answerInvitation.bind(null, invitation.id, false)}
          submitLabel="Decline"
          variant="outline"
        />
      </div>
    </Panel>
  ));
}
