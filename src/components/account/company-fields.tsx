import { TextAreaField, TextField } from "@/components/forms/fields";

type CompanyFieldsProps = {
  company?: {
    name: string;
    summary: string;
    city: string | null;
    province: string | null;
  };
  isNameLocked?: boolean;
};

export function CompanyFields({ company, isNameLocked }: CompanyFieldsProps) {
  return (
    <>
      <TextField
        name="name"
        label="Company name"
        autoComplete="organization"
        required
        minLength={2}
        maxLength={160}
        readOnly={isNameLocked}
        defaultValue={company?.name}
        hint={
          isNameLocked
            ? "The name of an approved company cannot be changed"
            : undefined
        }
      />
      <TextAreaField
        name="summary"
        label="What the company supplies"
        hint="Shown on your public page after approval"
        rows={5}
        maxLength={2000}
        defaultValue={company?.summary}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          name="city"
          label="City in China"
          maxLength={80}
          defaultValue={company?.city ?? ""}
        />
        <TextField
          name="province"
          label="Province"
          maxLength={80}
          defaultValue={company?.province ?? ""}
        />
      </div>
    </>
  );
}
