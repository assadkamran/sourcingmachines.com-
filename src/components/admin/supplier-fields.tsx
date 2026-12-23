import { SeoFields } from "@/components/admin/seo-fields";
import type { Database } from "@/types/database";
import { TextAreaField, TextField } from "@/components/forms/fields";

type Supplier = Database["public"]["Tables"]["organizations"]["Row"];

export function SupplierFields({ supplier }: { supplier?: Supplier }) {
  return (
    <>
      <TextField
        name="name"
        label="Company name"
        required
        minLength={2}
        maxLength={160}
        defaultValue={supplier?.name}
      />
      <TextAreaField
        name="summary"
        label="Public summary"
        rows={4}
        maxLength={2000}
        defaultValue={supplier?.summary}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          name="city"
          label="City"
          maxLength={80}
          defaultValue={supplier?.city ?? ""}
        />
        <TextField
          name="province"
          label="Province"
          maxLength={80}
          defaultValue={supplier?.province ?? ""}
        />
        {!supplier && (
          <>
            <TextField
              name="country_code"
              label="Country code"
              required
              maxLength={2}
              defaultValue="CN"
            />
            <TextField
              name="slug"
              label="Web address"
              maxLength={80}
              hint="Leave empty to create it from the name"
            />
          </>
        )}
      </div>
      {supplier && (
        <SeoFields
          title={supplier.name}
          description={supplier.summary}
          path={`/suppliers/${supplier.slug}`}
          defaultTitle={supplier.seo_title}
          defaultDescription={supplier.seo_description}
        />
      )}
    </>
  );
}
