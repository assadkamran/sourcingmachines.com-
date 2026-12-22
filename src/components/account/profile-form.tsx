import { ActionForm } from "@/components/forms/action-form";
import { SelectField, TextField } from "@/components/forms/fields";
import { saveProfile } from "@/features/accounts/actions";
import { countries } from "@/lib/utils/countries";

type ProfileFormProps = {
  profile: {
    full_name: string | null;
    company_name: string | null;
    country_code: string | null;
  };
};

export function ProfileForm({ profile }: ProfileFormProps) {
  return (
    <ActionForm action={saveProfile} submitLabel="Save profile">
      <TextField
        name="full_name"
        label="Your name"
        autoComplete="name"
        required
        maxLength={120}
        defaultValue={profile.full_name ?? ""}
      />
      <TextField
        name="company_name"
        label="Company (optional)"
        autoComplete="organization"
        maxLength={160}
        defaultValue={profile.company_name ?? ""}
      />
      <SelectField
        name="country_code"
        label="Country"
        autoComplete="country"
        required
        defaultValue={profile.country_code ?? ""}
      >
        <option value="">Choose a country</option>
        {countries.map(({ code, name }) => (
          <option key={code} value={code}>
            {name}
          </option>
        ))}
      </SelectField>
    </ActionForm>
  );
}
