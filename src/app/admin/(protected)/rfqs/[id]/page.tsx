import Link from "next/link";
import { notFound } from "next/navigation";
import { AuditHistory, getEmails } from "@/components/admin/audit-list";
import { ReasonForm } from "@/components/admin/reason-form";
import { Conversation, RequestFacts } from "@/components/rfqs/conversation";
import { linkStyles, PageHeading, Panel, Status } from "@/components/ui/panels";
import { setRfqStatus } from "@/features/admin/actions";
import { getConversation } from "@/features/rfqs/service";
import { requireAdmin } from "@/lib/auth/admin";
import { idSchema, rfqStatuses } from "@/lib/validation/admin";

export const metadata = { title: "Quote request" };

export default async function AdminRfqPage({
  params,
}: PageProps<"/admin/rfqs/[id]">) {
  const { supabase } = await requireAdmin();
  const id = idSchema.safeParse((await params).id);
  if (!id.success) notFound();

  const { data: rfq, error } = await supabase
    .from("rfqs")
    .select("*, organizations(id, name), profiles(full_name, company_name)")
    .eq("id", id.data)
    .maybeSingle();
  if (error) throw error;
  if (!rfq) notFound();
  const [emails, conversation] = await Promise.all([
    getEmails(supabase, [rfq.buyer_id]),
    getConversation(supabase, rfq.id),
  ]);

  return (
    <>
      <PageHeading
        title={`Quote request ${rfq.reference}`}
        parent={{ href: "/admin/rfqs", label: "Quote requests" }}
      >
        <Status value={rfq.status} />
      </PageHeading>
      <div className="grid items-start gap-6 xl:grid-cols-[1.6fr_1fr]">
        <div className="grid gap-6">
          <Panel title="Request">
            <RequestFacts rfq={rfq}>
              <dt className="font-semibold">Machine</dt>
              <dd>
                <Link
                  href={`/admin/listings/${rfq.listing_id}`}
                  className={linkStyles}
                >
                  {rfq.listing_title}
                </Link>
              </dd>
              <dt className="font-semibold">Supplier</dt>
              <dd>
                <Link
                  href={`/admin/suppliers/${rfq.organizations.id}`}
                  className={linkStyles}
                >
                  {rfq.organizations.name}
                </Link>
              </dd>
              <dt className="font-semibold">Buyer</dt>
              <dd className="min-w-0">
                {[
                  rfq.profiles.full_name,
                  rfq.profiles.company_name,
                  emails.get(rfq.buyer_id),
                ]
                  .filter(Boolean)
                  .join(", ")}
              </dd>
            </RequestFacts>
          </Panel>
          <Panel
            title="Conversation"
            intro="For support only. Administrators can read it but cannot write in it."
          >
            <Conversation
              messages={conversation.messages}
              history={conversation.history}
              names={{
                buyer: rfq.profiles.full_name ?? "Buyer",
                supplier: rfq.organizations.name,
              }}
            />
          </Panel>
        </div>
        <div className="grid gap-6">
          <Panel title="Status">
            <ReasonForm
              key={rfq.status}
              action={setRfqStatus.bind(null, rfq.id)}
              choiceLabel="New status"
              choices={rfqStatuses
                .filter((value) => value !== rfq.status)
                .map((value) => ({
                  value,
                  label: value.charAt(0).toUpperCase() + value.slice(1),
                }))}
              submitLabel="Change status"
              reasonHint="Recorded in the audit log. The buyer and supplier see that an administrator changed the status, not the reason."
            />
          </Panel>
          <Panel title="History">
            <AuditHistory
              supabase={supabase}
              entityType="rfq"
              entityId={rfq.id}
            />
          </Panel>
        </div>
      </div>
    </>
  );
}
