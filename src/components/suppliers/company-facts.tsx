import { formatLocation, countryName } from "@/lib/utils/format-listing";
import type { Database } from "@/types/database";

type Tables = Database["public"]["Tables"];

// The details as text, for a locked application and for the administrator.
export function CompanyFacts({
  company,
  details,
}: {
  company: Pick<
    Tables["organizations"]["Row"],
    "name" | "summary" | "city" | "province" | "country_code"
  >;
  details: Tables["organization_details"]["Row"] | null;
}) {
  const facts = [
    ["Company name", company.name],
    ["Registration number", details?.registration_number],
    [
      "Location",
      formatLocation({
        city: company.city,
        province: company.province,
        country: countryName(company.country_code),
      }),
    ],
    ["Business address", details?.business_address],
    ["Description", company.summary],
    ["Contact person", details?.contact_name],
    ["Job title", details?.contact_role],
    [
      "Phone",
      details?.contact_phone &&
        `${details.contact_phone} (${details.show_phone ? "public" : "private"})`,
    ],
    [
      "Confirmed email",
      details?.company_email &&
        `${details.company_email} (${details.show_email ? "public" : "private"})`,
    ],
  ];
  return (
    <dl className="divide-y divide-line border-y border-line">
      {facts.map(([label, value]) => (
        <div key={label} className="grid gap-1 py-3 sm:grid-cols-[12rem_1fr]">
          <dt className="text-ink-soft">{label}</dt>
          <dd className="min-w-0 break-words whitespace-pre-line">
            {value || "Not given"}
          </dd>
        </div>
      ))}
    </dl>
  );
}
