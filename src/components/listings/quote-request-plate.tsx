const requestFields = [
  { label: "Machine", detail: "The listing you are asking about" },
  { label: "Quantity", detail: "How many units you need" },
  { label: "Destination", detail: "The country it will be delivered to" },
  { label: "Timeline", detail: "When you need it" },
  { label: "Message", detail: "Anything else the supplier should know" },
];

const replyFields = [
  { label: "Price", detail: "An amount and its currency" },
  { label: "Validity", detail: "How long the price holds" },
  { label: "Lead time", detail: "How soon the machine can be ready" },
  { label: "Notes", detail: "Terms, options and open questions" },
];

type QuoteRequestPlateProps = {
  showReply?: boolean;
};

export function QuoteRequestPlate({
  showReply = false,
}: QuoteRequestPlateProps) {
  return (
    <div className="grid gap-9 plate p-7 sm:p-9">
      <FieldList heading="What you will send" fields={requestFields} />
      {showReply && (
        <FieldList heading="What a quote will tell you" fields={replyFields} />
      )}
    </div>
  );
}

type FieldListProps = {
  heading: string;
  fields: { label: string; detail: string }[];
};

function FieldList({ heading, fields }: FieldListProps) {
  return (
    <section>
      <h3 className="text-xl font-bold">{heading}</h3>
      <dl className="mt-4 divide-y divide-machine-line border-y border-machine-line">
        {fields.map(({ label, detail }) => (
          <div
            key={label}
            className="grid gap-x-4 py-3 sm:grid-cols-[7.5rem_1fr]"
          >
            <dt className="font-semibold">{label}</dt>
            <dd className="text-machine-soft">{detail}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
