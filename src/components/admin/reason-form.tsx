import type { FormAction } from "@/lib/actions/result";
import { ActionForm } from "@/components/forms/action-form";
import { SelectField, TextAreaField } from "@/components/forms/fields";

type ReasonFormProps = {
  action: FormAction;
  choiceLabel: string;
  choices: { value: string; label: string }[];
  submitLabel: string;
  reasonHint: string;
  confirmMessage?: string;
};

// A choice plus the reason that goes into the audit log.
export function ReasonForm({
  action,
  choiceLabel,
  choices,
  submitLabel,
  reasonHint,
  confirmMessage,
}: ReasonFormProps) {
  return (
    <ActionForm
      action={action}
      submitLabel={submitLabel}
      variant="outline"
      resetOnSuccess
      confirmMessage={confirmMessage}
    >
      <SelectField name="choice" label={choiceLabel} required defaultValue="">
        <option value="">Choose</option>
        {choices.map(({ value, label }) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </SelectField>
      <TextAreaField
        name="reason"
        label="Reason"
        required
        maxLength={2000}
        hint={reasonHint}
      />
    </ActionForm>
  );
}
