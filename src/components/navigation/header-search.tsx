import Form from "next/form";
import { MAX_QUERY_LENGTH } from "@/lib/validation/machine-search";

type HeaderSearchProps = {
  inputId: string;
  className?: string;
  onSubmit?: () => void;
};

export function HeaderSearch({
  inputId,
  className = "",
  onSubmit,
}: HeaderSearchProps) {
  return (
    <Form
      action="/machines"
      role="search"
      aria-label="Search machinery"
      onSubmit={onSubmit}
      className={`flex ${className}`.trim()}
    >
      <label htmlFor={inputId} className="sr-only">
        Search machinery
      </label>
      <input
        id={inputId}
        type="search"
        name="q"
        maxLength={MAX_QUERY_LENGTH}
        placeholder="Search machinery"
        className="h-11 min-w-0 flex-1 rounded-l-sm border border-r-0 border-ink-soft/60 bg-white px-3.5 text-base placeholder:text-ink-soft"
      />
      <button
        type="submit"
        className="h-11 rounded-r-sm bg-machine px-4 text-base font-semibold text-white hover:bg-machine-deep"
      >
        Search
      </button>
    </Form>
  );
}
