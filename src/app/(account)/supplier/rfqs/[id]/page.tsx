import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/forms/action-form";
import {
  SelectField,
  TextAreaField,
  TextField,
} from "@/components/forms/fields";
import { Conversation, RequestFacts } from "@/components/rfqs/conversation";
import { MarkRead } from "@/components/notifications/read";
import { MessageForm } from "@/components/rfqs/message-form";
import { linkStyles, PageHeading, Panel, Status } from "@/components/ui/panels";
import { replyAsSupplier, sendQuote } from "@/features/rfqs/actions";
import { findRfq, getConversation } from "@/features/rfqs/service";
import { requireUser } from "@/lib/auth/session";
import { countryName } from "@/lib/utils/format-listing";
import { quoteCurrencies } from "@/lib/validation/rfq";

export const metadata = { title: "Quote request" };

const explanations = {
  open: "The buyer is waiting for your first reply.",
  replied: "Your company has replied.",
  negotiating: "The buyer marked this request as negotiating.",
  closed: "This request is closed. It takes no more messages.",
  cancelled: "This request was cancelled. It takes no more messages.",
};

export default async function SupplierRfqPage({
  params,
}: PageProps<"/supplier/rfqs/[id]">) {
  const { supabase } = await requireUser("/supplier/rfqs");
  const rfq = await findRfq(supabase, "supplier", (await params).id);
  if (!rfq) notFound();
  const [{ messages, history, parties }, people] = await Promise.all([
    getConversation(supabase, rfq.id),
    supabase.rpc("company_people", { organization_id: rfq.organization_id }),
  ]);
  if (people.error) throw people.error;
  const senders = new Map(
    people.data.map(({ user_id, full_name }) => [
      user_id,
      full_name || "a colleague",
    ]),
  );
  const buyer = parties?.buyer_name ?? "Buyer";
  const isFinished = ["closed", "cancelled"].includes(rfq.status);
  const today = new Date().toISOString().slice(0, 10);

  return (
    <>
      <MarkRead record={rfq.id} side="supplier" />
      <PageHeading title={rfq.listing_title}>
        <Status value={rfq.status} />
      </PageHeading>
      <div className="grid max-w-3xl gap-6">
        <p>
          <Link href="/supplier/rfqs" className={linkStyles}>
            Back to requests received
          </Link>
        </p>
        <Panel
          title={`Request ${rfq.reference}`}
          intro={explanations[rfq.status]}
        >
          <RequestFacts rfq={rfq}>
            <dt className="font-semibold">Buyer</dt>
            <dd>
              {[
                parties?.buyer_name,
                parties?.buyer_company,
                parties?.buyer_country && countryName(parties.buyer_country),
              ]
                .filter(Boolean)
                .join(", ") || "Name not given"}
            </dd>
            <dt className="font-semibold">Sent to</dt>
            <dd>{parties?.supplier_name}</dd>
          </RequestFacts>
        </Panel>
        <Panel
          title="Conversation"
          intro="Only the buyer, your company and administrators can read this."
        >
          <Conversation
            messages={messages}
            history={history}
            names={{
              buyer,
              supplier: parties?.supplier_name ?? "Your company",
            }}
            senders={senders}
            viewer="supplier"
          />
          {!isFinished && (
            <div className="mt-6 border-t border-line pt-6">
              <MessageForm action={replyAsSupplier.bind(null, rfq.id)} />
            </div>
          )}
        </Panel>
        {!isFinished && (
          <Panel
            title="Send a quote"
            intro="A sent quote cannot be changed. If something changes, send a new one."
          >
            <ActionForm
              action={sendQuote.bind(null, rfq.id)}
              submitLabel="Send quote"
              pendingLabel="Sending"
              resetOnSuccess
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField
                  name="price"
                  label={`Total price for ${rfq.quantity} ${rfq.quantity === 1 ? "unit" : "units"}`}
                  inputMode="decimal"
                  required
                  maxLength={15}
                />
                <SelectField
                  name="currency"
                  label="Currency"
                  required
                  defaultValue="USD"
                >
                  {quoteCurrencies.map((code) => (
                    <option key={code}>{code}</option>
                  ))}
                </SelectField>
                <TextField
                  name="valid_until"
                  label="Valid until"
                  type="date"
                  required
                  min={today}
                />
                <TextField
                  name="lead_time"
                  label="Lead time"
                  required
                  maxLength={200}
                  hint="For example: 6 weeks after deposit"
                />
              </div>
              <TextAreaField
                name="body"
                label="Notes"
                required
                rows={4}
                maxLength={4000}
                hint="What the price includes, delivery terms and options"
              />
            </ActionForm>
          </Panel>
        )}
      </div>
    </>
  );
}
