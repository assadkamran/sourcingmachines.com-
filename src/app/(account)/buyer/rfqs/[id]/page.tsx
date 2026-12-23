import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/forms/action-form";
import { Conversation, RequestFacts } from "@/components/rfqs/conversation";
import { MarkRead } from "@/components/notifications/read";
import { MessageForm } from "@/components/rfqs/message-form";
import { linkStyles, PageHeading, Panel, Status } from "@/components/ui/panels";
import { replyAsBuyer, setOwnRfqStatus } from "@/features/rfqs/actions";
import { findRfq, getConversation } from "@/features/rfqs/service";
import { requireUser } from "@/lib/auth/session";

export const metadata = { title: "Quote request" };

const explanations = {
  open: "The supplier has not replied yet.",
  replied: "The supplier has replied. Read the answer below.",
  negotiating: "You marked this request as negotiating.",
  closed: "This request is closed. It takes no more messages.",
  cancelled: "This request was cancelled. It takes no more messages.",
};

export default async function BuyerRfqPage({
  params,
  searchParams,
}: PageProps<"/buyer/rfqs/[id]">) {
  const { supabase } = await requireUser("/buyer/rfqs");
  const rfq = await findRfq(supabase, "buyer", (await params).id);
  if (!rfq) notFound();
  const [{ messages, history, parties }, listing, { sent }] = await Promise.all(
    [
      getConversation(supabase, rfq.id),
      supabase
        .from("listings")
        .select("slug")
        .eq("id", rfq.listing_id)
        .eq("status", "approved")
        .maybeSingle(),
      searchParams,
    ],
  );
  const supplier = parties?.supplier_name ?? "Supplier";
  const isFinished = ["closed", "cancelled"].includes(rfq.status);

  return (
    <>
      <MarkRead record={rfq.id} side="buyer" />
      <PageHeading title={rfq.listing_title}>
        <Status value={rfq.status} />
      </PageHeading>
      <div className="grid max-w-3xl gap-6">
        <p>
          <Link href="/buyer/rfqs" className={linkStyles}>
            Back to your requests
          </Link>
        </p>
        {sent === "1" && rfq.status === "open" && messages.length === 0 && (
          <p
            role="status"
            className="rounded-plate border-l-4 border-machine bg-white p-5 text-lg"
          >
            Request sent to {supplier}. Your reference is{" "}
            <strong className="font-semibold">{rfq.reference}</strong>. The
            answer will appear on this page. You will also find it under
            Notifications. We do not send emails yet.
          </p>
        )}
        <Panel
          title={`Your request ${rfq.reference}`}
          intro={explanations[rfq.status]}
        >
          <RequestFacts rfq={rfq}>
            <dt className="font-semibold">Supplier</dt>
            <dd>{supplier}</dd>
            <dt className="font-semibold">Machine</dt>
            <dd>
              {listing.data ? (
                <Link
                  href={`/machines/${listing.data.slug}`}
                  className={linkStyles}
                >
                  {rfq.listing_title}
                </Link>
              ) : (
                `${rfq.listing_title} (no longer listed)`
              )}
            </dd>
          </RequestFacts>
        </Panel>
        <Panel title="Conversation">
          <Conversation
            messages={messages}
            history={history}
            names={{ buyer: parties?.buyer_name ?? "Buyer", supplier }}
            viewer="buyer"
          />
          {!isFinished && (
            <div className="mt-6 border-t border-line pt-6">
              <MessageForm action={replyAsBuyer.bind(null, rfq.id)} />
            </div>
          )}
        </Panel>
        {!isFinished && (
          <Panel
            title="Change the status"
            intro="Close the request when you are done, whatever you decided. Cancel it if you no longer need the machine. Both are final."
          >
            <div className="flex flex-wrap gap-4">
              {rfq.status === "replied" && (
                <ActionForm
                  key="negotiating"
                  action={setOwnRfqStatus.bind(null, rfq.id, "negotiating")}
                  submitLabel="Mark as negotiating"
                  variant="outline"
                />
              )}
              <ActionForm
                key="closed"
                action={setOwnRfqStatus.bind(null, rfq.id, "closed")}
                submitLabel="Close request"
                variant="outline"
                confirmMessage="Close this request? You cannot reopen it."
              />
              <ActionForm
                key="cancelled"
                action={setOwnRfqStatus.bind(null, rfq.id, "cancelled")}
                submitLabel="Cancel request"
                variant="outline"
                confirmMessage="Cancel this request? You cannot reopen it."
              />
            </div>
          </Panel>
        )}
      </div>
    </>
  );
}
