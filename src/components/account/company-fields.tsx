import {
  CheckField,
  SelectField,
  TextAreaField,
  TextField,
} from "@/components/forms/fields";
import { countries } from "@/lib/utils/countries";
import type { Database } from "@/types/database";

type Tables = Database["public"]["Tables"];

type CompanyFieldsProps = {
  email: string;
  company?: Pick<
    Tables["organizations"]["Row"],
    "name" | "summary" | "city" | "province" | "country_code"
  >;
  details?: Tables["organization_details"]["Row"] | null;
  // The approval was about these facts, so they stay as they were.
  isApproved?: boolean;
};

export function CompanyFields({
  email,
  company,
  details,
  isApproved = false,
}: CompanyFieldsProps) {
  const isNumberLocked = isApproved && Boolean(details?.registration_number);
  const locked = "This cannot be changed after approval";
  return (
    <div className="grid gap-8">
      <p className="text-ink-soft">
        Fields marked * are needed before an administrator can review the
        company. You can save a draft without them, except the company name.
      </p>
      <Group
        title="Company"
        intro="Shown on your public page after approval, except the registration number and address."
      >
        <TextField
          name="name"
          label="Company name *"
          autoComplete="organization"
          required
          minLength={2}
          maxLength={160}
          readOnly={isApproved}
          defaultValue={company?.name}
          hint={isApproved ? locked : undefined}
        />
        <TextField
          name="registration_number"
          label="Company registration number *"
          autoComplete="off"
          maxLength={60}
          readOnly={isNumberLocked}
          defaultValue={details?.registration_number ?? ""}
          hint={
            isNumberLocked
              ? `Private. ${locked}`
              : "Private. The number on your business license"
          }
        />
        {isApproved ? (
          <input
            type="hidden"
            name="country_code"
            value={company?.country_code}
          />
        ) : (
          <SelectField
            name="country_code"
            label="Country *"
            required
            defaultValue={company?.country_code ?? ""}
          >
            <option value="">Choose the country</option>
            {countries.map(({ code, name }) => (
              <option key={code} value={code}>
                {name}
              </option>
            ))}
          </SelectField>
        )}
        <TextField
          name="city"
          label="City"
          maxLength={80}
          defaultValue={company?.city ?? ""}
        />
        <TextField
          name="province"
          label="Province or region"
          maxLength={80}
          defaultValue={company?.province ?? ""}
        />
        <TextAreaField
          name="summary"
          label="Company description"
          rows={5}
          maxLength={2000}
          defaultValue={company?.summary}
          hint="What you supply and what buyers should know"
          className="sm:col-span-2"
        />
        <TextAreaField
          name="business_address"
          label="Business address"
          rows={2}
          maxLength={500}
          defaultValue={details?.business_address ?? ""}
          hint="Private. Only administrators see the full address"
          className="sm:col-span-2"
        />
      </Group>
      <Group
        title="Contact person"
        intro="Private. Only administrators see this unless you choose otherwise below."
      >
        <TextField
          name="contact_name"
          label="Full name *"
          autoComplete="name"
          maxLength={120}
          defaultValue={details?.contact_name ?? ""}
        />
        <TextField
          name="contact_role"
          label="Job title"
          autoComplete="organization-title"
          maxLength={120}
          defaultValue={details?.contact_role ?? ""}
        />
        <TextField
          name="contact_phone"
          label="Phone number *"
          type="tel"
          autoComplete="tel"
          maxLength={30}
          defaultValue={details?.contact_phone ?? ""}
          hint="With the country code, for example +86 755 1234 5678"
        />
        <div className="min-w-0">
          <p className="mb-1 font-semibold">Company email</p>
          <p className="break-words">{details?.company_email ?? email}</p>
          <p className="mt-1 text-sm text-ink-soft">
            The confirmed address of your account
          </p>
        </div>
        <div className="sm:col-span-2">
          <CheckField
            name="show_email"
            label="Show the company email on our public page"
            defaultChecked={details?.show_email}
          />
          <CheckField
            name="show_phone"
            label="Show the phone number on our public page"
            defaultChecked={details?.show_phone}
            hint="Buyers can always reach you through quote requests, so you can leave both off."
          />
        </div>
      </Group>
    </div>
  );
}

function Group({
  title,
  intro,
  children,
}: {
  title: string;
  intro: string;
  children: React.ReactNode;
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="text-lg font-bold">{title}</legend>
      <p className="mt-1 mb-3 text-ink-soft">{intro}</p>
      <div className="grid gap-4 sm:grid-cols-2">{children}</div>
    </fieldset>
  );
}
