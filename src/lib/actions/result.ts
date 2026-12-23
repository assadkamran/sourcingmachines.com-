import type { z } from "zod";

export type ActionState = {
  errors?: string[];
  success?: string;
  // Shown once, to copy. It is not stored anywhere in readable form.
  link?: string;
};

export type FormAction = (
  state: ActionState,
  form: FormData,
) => Promise<ActionState>;

export const invalid = (error: z.ZodError): ActionState => ({
  errors: [...new Set(error.issues.map((issue) => issue.message))],
});

export function failed(error: { code?: string; message: string }): ActionState {
  if (error.code === "23505")
    return {
      errors: ["This web address is already in use. Choose another one."],
    };
  // Our database functions raise readable messages. Anything else is internal.
  const isReadable =
    ["42501", "23514", "P0002"].includes(error.code ?? "") &&
    !/violates|permission denied/.test(error.message);
  if (!isReadable) console.error("Action failed", error);
  return {
    errors: [
      isReadable
        ? error.message
        : "The change was not saved. Check the details and try again.",
    ],
  };
}

export const notSaved: ActionState = {
  errors: ["Nothing was changed. The item is missing or you cannot edit it."],
};
