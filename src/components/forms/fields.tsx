"use client";

import { useId } from "react";

// Next.js keeps the previous page mounted but hidden, so fixed ids could match a
// field on that page. useId keeps every label tied to its own field.
const control =
  "w-full rounded-sm border border-ink-soft/60 bg-white px-3 text-base text-ink";

type BaseProps = {
  label: string;
  hint?: string;
  name: string;
  className?: string;
};

function Field({
  id,
  label,
  hint,
  className = "",
  children,
}: Omit<BaseProps, "name"> & { id: string; children: React.ReactNode }) {
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1 block font-semibold">
        {label}
      </label>
      {children}
      {hint && (
        <p id={`${id}-hint`} className="mt-1 text-sm text-ink-soft">
          {hint}
        </p>
      )}
    </div>
  );
}

const describedBy = (id: string, hint?: string) =>
  hint ? `${id}-hint` : undefined;

export function TextField({
  hint,
  label,
  className,
  ...input
}: BaseProps & Omit<React.ComponentProps<"input">, "id" | "name">) {
  const id = useId();
  return (
    <Field id={id} label={label} hint={hint} className={className}>
      <input
        {...input}
        id={id}
        aria-describedby={describedBy(id, hint)}
        className={`h-11 file:mr-3 file:h-full file:font-semibold ${control}`}
      />
    </Field>
  );
}

export function TextAreaField({
  hint,
  label,
  className,
  ...input
}: BaseProps & Omit<React.ComponentProps<"textarea">, "id" | "name">) {
  const id = useId();
  return (
    <Field id={id} label={label} hint={hint} className={className}>
      <textarea
        rows={3}
        {...input}
        id={id}
        aria-describedby={describedBy(id, hint)}
        className={`py-2 ${control}`}
      />
    </Field>
  );
}

export function SelectField({
  hint,
  label,
  className,
  children,
  ...input
}: BaseProps & Omit<React.ComponentProps<"select">, "id" | "name">) {
  const id = useId();
  return (
    <Field id={id} label={label} hint={hint} className={className}>
      <select
        {...input}
        id={id}
        aria-describedby={describedBy(id, hint)}
        className={`select-arrow h-11 ${control}`}
      >
        {children}
      </select>
    </Field>
  );
}

export function CheckField({
  label,
  hint,
  ...input
}: { label: string; hint?: string; name: string } & Omit<
  React.ComponentProps<"input">,
  "id" | "name" | "type"
>) {
  const id = useId();
  return (
    <div>
      <label className="inline-flex min-h-11 items-center gap-3 font-semibold">
        <input
          {...input}
          type="checkbox"
          aria-describedby={describedBy(id, hint)}
          className="size-5 shrink-0 accent-machine"
        />
        {label}
      </label>
      {hint && (
        <p id={`${id}-hint`} className="text-sm text-ink-soft">
          {hint}
        </p>
      )}
    </div>
  );
}
