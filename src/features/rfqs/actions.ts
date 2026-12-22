"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import {
  type ActionState,
  failed,
  invalid,
  notSaved,
} from "@/lib/actions/result";
import { getSession, requireUser } from "@/lib/auth/session";
import {
  buyerStatuses,
  messageSchema,
  quoteSchema,
} from "@/lib/validation/rfq";
import { createRfq, findRfq } from "./service";

// Buyer and supplier actions are separate. Each one checks that the person is on
// that side of this request, then the database checks it again.

// Not a redirect: that would throw away the text in the form.
const signedOut: ActionState = {
  errors: [
    "You are signed out, so nothing was sent. Sign in again in another tab, then come back and send this. Your text is still here.",
  ],
};

const refused: ActionState = {
  errors: ["You cannot do this on this quote request."],
};

function done(success: string): ActionState {
  revalidatePath("/", "layout");
  return { success };
}

export async function sendRfq(
  listingId: string,
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const { supabase, user } = await getSession();
  if (!user) return signedOut;
  const result = await createRfq(supabase, {
    ...Object.fromEntries(form),
    listing_id: listingId,
  });
  if (!result.ok) return { errors: result.errors };
  revalidatePath("/", "layout");
  redirect(`/buyer/rfqs/${result.id}?sent=1`);
}

async function sendMessage(
  side: "buyer" | "supplier",
  rfqId: string,
  form: FormData,
): Promise<ActionState> {
  const { supabase, user } = await getSession();
  if (!user) return signedOut;
  const rfq = await findRfq(supabase, side, rfqId);
  if (!rfq) return refused;
  const input = messageSchema.safeParse(Object.fromEntries(form));
  if (!input.success) return invalid(input.error);
  const { error } = await supabase
    .from("rfq_messages")
    .insert({ rfq_id: rfq.id, body: input.data.body } as never);
  return error ? failed(error) : done("Message sent.");
}

export async function replyAsBuyer(
  rfqId: string,
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  return sendMessage("buyer", rfqId, form);
}

export async function replyAsSupplier(
  rfqId: string,
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  return sendMessage("supplier", rfqId, form);
}

export async function sendQuote(
  rfqId: string,
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const { supabase, user } = await getSession();
  if (!user) return signedOut;
  const rfq = await findRfq(supabase, "supplier", rfqId);
  if (!rfq) return refused;
  const input = quoteSchema.safeParse(Object.fromEntries(form));
  if (!input.success) return invalid(input.error);
  const { error } = await supabase
    .from("rfq_messages")
    // The database sets the sender, so the types ask for more than we may send.
    .insert({ ...input.data, rfq_id: rfq.id, kind: "quote" } as never);
  return error ? failed(error) : done("Quote sent.");
}

export async function setOwnRfqStatus(
  rfqId: string,
  status: (typeof buyerStatuses)[number],
): Promise<ActionState> {
  const { supabase } = await requireUser("/buyer/rfqs");
  const rfq = await findRfq(supabase, "buyer", rfqId);
  if (!rfq) return refused;
  const next = z.enum(buyerStatuses).safeParse(status);
  if (!next.success) return refused;
  const { data, error } = await supabase
    .from("rfqs")
    .update({ status: next.data })
    .eq("id", rfq.id)
    .select("id")
    .maybeSingle();
  if (error) return failed(error);
  if (!data) return notSaved;
  return done("Status changed.");
}
