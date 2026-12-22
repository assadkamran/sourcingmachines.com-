import { formatDate } from "@/components/ui/panels";
import type { getConversation } from "@/features/rfqs/service";
import { countryName, formatPrice } from "@/lib/utils/format-listing";

type ConversationData = Awaited<ReturnType<typeof getConversation>>;

type RequestFactsProps = {
  rfq: {
    listing_title: string;
    quantity: number;
    destination_country: string;
    target_timeline: string;
    message: string;
    created_at: string;
  };
  children?: React.ReactNode;
};

export function RequestFacts({ rfq, children }: RequestFactsProps) {
  const facts = [
    { label: "Quantity", value: rfq.quantity },
    { label: "Destination", value: countryName(rfq.destination_country) },
    { label: "Timeline", value: rfq.target_timeline },
    { label: "Sent", value: `${formatDate(rfq.created_at)} UTC` },
  ];
  return (
    <>
      <dl className="grid gap-x-4 gap-y-2 break-words sm:grid-cols-[8rem_1fr]">
        {children}
        {facts.map(({ label, value }) => (
          <div key={label} className="contents">
            <dt className="font-semibold">{label}</dt>
            <dd className="min-w-0">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-5 border-t border-line pt-5 break-words whitespace-pre-wrap">
        {rfq.message}
      </p>
    </>
  );
}

type ConversationProps = {
  messages: ConversationData["messages"];
  history: ConversationData["history"];
  names: { buyer: string; supplier: string };
  // Which colleague wrote a message. Shown to the supplier's own people only.
  senders?: Map<string, string>;
  viewer?: "buyer" | "supplier";
};

const dateOnly = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeZone: "UTC",
});

export function Conversation({
  messages,
  history,
  names,
  senders,
  viewer,
}: ConversationProps) {
  const today = new Date().toISOString().slice(0, 10);
  const entries = [
    ...messages.map((message) => ({ at: message.created_at, message })),
    // The first reply sets this one, so the reply itself already shows it.
    ...history
      .filter(
        (event) =>
          event.new_status !== "replied" ||
          event.changed_by === "administrator",
      )
      .map((event) => ({ at: event.created_at, event })),
  ].toSorted((a, b) => Date.parse(a.at) - Date.parse(b.at));
  if (entries.length === 0) return <p>No replies yet.</p>;

  return (
    <ol className="grid gap-4">
      {entries.map((entry) => {
        if ("event" in entry) {
          const { event } = entry;
          return (
            <li key={`event-${event.id}`} className="text-ink-soft">
              Status changed to {event.new_status} by the {event.changed_by},{" "}
              {formatDate(event.created_at)} UTC
            </li>
          );
        }
        const { message } = entry;
        const isOwn = message.sender_party === viewer;
        const sender = senders?.get(message.sender_id);
        return (
          <li
            key={message.id}
            className={`rounded-plate border border-line p-4 break-words ${isOwn ? "bg-drawing sm:ml-10" : "bg-white sm:mr-10"}`}
          >
            <p className="font-semibold">
              {names[message.sender_party]}
              {message.sender_party === "supplier" && sender && `, ${sender}`}
              {isOwn && !sender && " (you)"}
            </p>
            {message.kind === "quote" &&
              message.price !== null &&
              message.currency && (
                <dl className="my-3 grid gap-x-4 gap-y-1 border-y border-line py-3 sm:grid-cols-[8rem_1fr]">
                  <dt className="font-semibold">Quote, total</dt>
                  <dd className="text-lg font-bold">
                    {formatPrice({
                      visibility: "indicative",
                      currency: message.currency,
                      amount: message.price,
                    })}
                  </dd>
                  <dt className="font-semibold">Valid until</dt>
                  <dd>
                    {dateOnly.format(new Date(`${message.valid_until}T00:00Z`))}
                    {message.valid_until! < today && " (expired)"}
                  </dd>
                  <dt className="font-semibold">Lead time</dt>
                  <dd>{message.lead_time}</dd>
                </dl>
              )}
            <p className="whitespace-pre-wrap">{message.body}</p>
            <p className="mt-2 text-sm text-ink-soft">
              {formatDate(message.created_at)} UTC
            </p>
          </li>
        );
      })}
    </ol>
  );
}
