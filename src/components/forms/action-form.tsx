"use client";

import {
  startTransition,
  useActionState,
  useEffect,
  useRef,
  useState,
} from "react";
import { unstable_rethrow } from "next/navigation";
import { buttonStyles } from "@/components/ui/button-styles";
import type { ActionState, FormAction } from "@/lib/actions/result";

const MAX_FILE_BYTES = 10 * 1024 * 1024;

// Without this, a lost connection or a server error replaces the whole page and
// everything typed in the form is gone.
const noAnswer: ActionState = {
  errors: [
    "The server did not answer. Your entries are still here. Check whether they were saved before you try again.",
  ],
};

type ActionFormProps = {
  action: FormAction;
  submitLabel: string;
  children?: React.ReactNode;
  variant?: "machine" | "outline";
  resetOnSuccess?: boolean;
  confirmMessage?: string;
  pendingLabel?: string;
  // A second button. It sends intent=submit along with the same fields.
  submitAlsoLabel?: string;
};

export function ActionForm({
  action,
  submitLabel,
  children,
  variant = "machine",
  resetOnSuccess = false,
  confirmMessage,
  pendingLabel = "Saving",
  submitAlsoLabel,
}: ActionFormProps) {
  const [state, formAction, isPending] = useActionState<ActionState, FormData>(
    async (previous, form) => {
      try {
        return await action(previous, form);
      } catch (error) {
        // Redirects and "not found" also arrive here.
        unstable_rethrow(error);
        console.error(error);
        return noAnswer;
      }
    },
    {},
  );
  const [fileError, setFileError] = useState<string>();
  const errors = fileError ? [fileError] : state.errors;
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.success && resetOnSuccess) formRef.current?.reset();
  }, [state, resetOnSuccess]);

  return (
    <form
      ref={formRef}
      // Submitting here, not through the action prop, keeps what was typed when
      // the server returns an error.
      onSubmit={(event) => {
        event.preventDefault();
        if (isPending) return;
        if (confirmMessage && !window.confirm(confirmMessage)) return;
        const form = new FormData(
          event.currentTarget,
          (event.nativeEvent as SubmitEvent).submitter,
        );
        // The server checks too, but it cuts off a request that is far too big.
        const isTooBig = [...form.values()].some(
          (value) => value instanceof File && value.size > MAX_FILE_BYTES,
        );
        setFileError(isTooBig ? "The file is larger than 10 MB" : undefined);
        if (!isTooBig) startTransition(() => formAction(form));
      }}
      className="grid gap-4"
    >
      {children}
      {errors && !isPending && (
        <div
          role="alert"
          className="rounded-sm border-l-4 border-red-700 bg-red-50 px-4 py-3 text-red-900"
        >
          <ul className="grid gap-1">
            {errors.map((error) => (
              <li key={error}>{error}</li>
            ))}
          </ul>
        </div>
      )}
      {state.warning && !isPending && (
        <div
          role="alert"
          className="rounded-sm border-l-4 border-signal bg-amber-50 px-4 py-3 text-ink"
        >
          <p className="font-semibold">{state.warning.message}</p>
          <ul className="mt-2 grid gap-1">
            {state.warning.links.map(({ href, label, note }) => (
              <li key={href} className="break-words">
                {/* A new tab, because the form is not saved. */}
                <a
                  href={href}
                  target="_blank"
                  className="font-semibold underline underline-offset-2"
                >
                  {label}
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>{" "}
                ({note})
              </li>
            ))}
          </ul>
        </div>
      )}
      <p role="status" className="font-medium text-machine empty:hidden">
        {isPending ? pendingLabel : state.success}
      </p>
      {state.link && !isPending && (
        <label className="block font-semibold">
          Link to copy
          <input
            readOnly
            value={state.link}
            onFocus={(event) => event.currentTarget.select()}
            className="mt-1 h-11 w-full rounded-sm border border-ink-soft/60 bg-shop px-3 font-normal"
          />
        </label>
      )}
      <div className="flex flex-wrap gap-3">
        <button
          type="submit"
          aria-disabled={isPending}
          className={buttonStyles(variant, "aria-disabled:opacity-60")}
        >
          {submitLabel}
        </button>
        {/* After the usual button: the Enter key presses the first one. */}
        {state.warning && !isPending && (
          <button
            type="submit"
            name={state.warning.name}
            value={state.warning.value}
            className={buttonStyles("outline")}
          >
            {state.warning.confirmLabel}
          </button>
        )}
        {submitAlsoLabel && (
          <button
            type="submit"
            name="intent"
            value="submit"
            aria-disabled={isPending}
            className={buttonStyles("machine", "aria-disabled:opacity-60")}
          >
            {submitAlsoLabel}
          </button>
        )}
      </div>
    </form>
  );
}
