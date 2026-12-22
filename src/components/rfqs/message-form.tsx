import { ActionForm } from "@/components/forms/action-form";
import { TextAreaField } from "@/components/forms/fields";
import type { FormAction } from "@/lib/actions/result";

export function MessageForm({ action }: { action: FormAction }) {
  return (
    <ActionForm
      action={action}
      submitLabel="Send message"
      pendingLabel="Sending"
      resetOnSuccess
    >
      <TextAreaField
        name="body"
        label="Your message"
        required
        rows={4}
        maxLength={4000}
        hint="A sent message cannot be changed or deleted"
      />
    </ActionForm>
  );
}
