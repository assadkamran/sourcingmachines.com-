import { ActionForm } from "@/components/forms/action-form";
import { TextField } from "@/components/forms/fields";
import { verifyAdminCode } from "@/features/admin/verify-actions";

export function CodeForm({ factorId }: { factorId: string }) {
  return (
    <ActionForm
      action={verifyAdminCode.bind(null, factorId)}
      submitLabel="Continue"
      pendingLabel="Checking the code"
    >
      <TextField
        name="code"
        label="6-digit code"
        inputMode="numeric"
        autoComplete="one-time-code"
        required
        maxLength={7}
      />
    </ActionForm>
  );
}
