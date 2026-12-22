import { SelectField } from "@/components/forms/fields";
import { buttonStyles } from "@/components/ui/button-styles";
import { Constants } from "@/types/database";

export const rfqStatusOptions = Constants.public.Enums.rfq_status;

export function RfqFilter({
  status,
  children,
}: {
  status: string | undefined;
  children?: React.ReactNode;
}) {
  return (
    <form className="mb-5 flex flex-wrap items-end gap-4">
      {children}
      <SelectField
        name="status"
        label="Status"
        defaultValue={status ?? ""}
        className="w-48"
      >
        <option value="">Any status</option>
        {rfqStatusOptions.map((value) => (
          <option key={value}>{value}</option>
        ))}
      </SelectField>
      <button type="submit" className={buttonStyles("outline")}>
        Filter
      </button>
    </form>
  );
}
