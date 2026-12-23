import { SeoFields } from "@/components/admin/seo-fields";
import type { Database } from "@/types/database";
import {
  SelectField,
  TextAreaField,
  TextField,
} from "@/components/forms/fields";

type Category = Database["public"]["Tables"]["categories"]["Row"];

export function CategoryFields({
  category,
  parents,
}: {
  category?: Category;
  parents: { id: string; name: string }[];
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <TextField
        name="name"
        label="Name"
        required
        minLength={2}
        maxLength={80}
        defaultValue={category?.name}
      />
      <SelectField
        name="parent_id"
        label="Parent category"
        defaultValue={category?.parent_id ?? ""}
      >
        <option value="">None, this is a main category</option>
        {parents
          .filter(({ id }) => id !== category?.id)
          .map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
      </SelectField>
      <TextField
        name="short_name"
        label="Short name for menus"
        maxLength={40}
        defaultValue={category?.short_name ?? ""}
      />
      <TextField
        name="sort_order"
        label="Order"
        inputMode="numeric"
        maxLength={5}
        defaultValue={category?.sort_order ?? 0}
        hint="Lower numbers come first"
      />
      <TextAreaField
        name="description"
        label="Description"
        maxLength={500}
        defaultValue={category?.description}
        className="sm:col-span-2"
      />
      <TextField
        name="slug"
        label="Web address"
        maxLength={80}
        defaultValue={category?.slug}
        hint="Leave empty to create it from the name"
      />
      <label className="flex min-h-11 items-center gap-3 self-center font-semibold">
        <input
          type="checkbox"
          name="is_active"
          defaultChecked={category?.is_active ?? true}
          className="size-5"
        />
        Active (visible to visitors)
      </label>
      <div className="sm:col-span-2">
        <SeoFields
          title={category?.name ?? ""}
          description={category?.description ?? ""}
          path={`/categories/${category?.slug ?? "…"}`}
          defaultTitle={category?.seo_title}
          defaultDescription={category?.seo_description}
        />
      </div>
    </div>
  );
}
