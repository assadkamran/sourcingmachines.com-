"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { type ActionState, failed, invalid } from "@/lib/actions/result";
import { requireAdmin } from "@/lib/auth/admin";
import { getSession, requireUser } from "@/lib/auth/session";
import {
  closePayment,
  isSelling,
  openPayment,
  paymentColumns,
  paymentMode,
  type PaymentOrder,
  pretendEvent,
  refundPayment,
} from "@/lib/payments/provider";
import { idSchema, reasonSchema } from "@/lib/validation/admin";
import {
  offerSchema,
  orderSchema,
  orderStepSchema,
} from "@/lib/validation/order";

function done(success: string): ActionState {
  revalidatePath("/", "layout");
  return { success };
}

// Where the payment service sends the buyer back to: the address they use now.
async function currentOrigin() {
  const origin = (await headers()).get("origin");
  if (!origin || !/^https?:\/\//.test(origin))
    throw new Error("The request has no origin");
  return origin;
}

// Null when the payment service does not answer. The order stays, so they can try again.
async function paymentAddress(order: PaymentOrder) {
  try {
    return await openPayment(order, await currentOrigin());
  } catch (problem) {
    console.error("The payment page did not open", problem);
    return null;
  }
}

// Buyers ------------------------------------------------------------------------------------

export async function startOrder(
  listingId: string,
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const { supabase, user } = await getSession();
  // Not a redirect: that would throw away the address in the form.
  if (!user)
    return {
      errors: [
        "You are signed out, so nothing was ordered. Sign in again in another tab, then send this form again.",
      ],
    };
  const id = idSchema.safeParse(listingId);
  const input = orderSchema.safeParse(Object.fromEntries(form));
  if (!id.success) return invalid(id.error);
  if (!input.success) return invalid(input.error);
  const { data, error } = await supabase.rpc("start_order", {
    listing: id.data,
    input: input.data,
  });
  if (error) return failed(error);
  const { data: order, error: readError } = await supabase
    .from("orders")
    .select(paymentColumns)
    .eq("id", data)
    .single();
  if (readError) return failed(readError);
  redirect((await paymentAddress(order)) ?? `/buyer/orders/${order.id}`);
}

// The person's own order, whatever else they may read.
async function ownOrder(orderId: string) {
  const { supabase, user } = await requireUser("/buyer/orders");
  const id = idSchema.safeParse(orderId);
  if (!id.success) return null;
  const { data, error } = await supabase
    .from("orders")
    .select(paymentColumns)
    .eq("id", id.data)
    .eq("buyer_id", user.id)
    .maybeSingle();
  if (error) throw error;
  return data && { supabase, order: data };
}

const noOrder: ActionState = { errors: ["This order was not found."] };

export async function cancelOwnOrder(orderId: string): Promise<ActionState> {
  const own = await ownOrder(orderId);
  if (!own) return noOrder;
  if (own.order.status === "awaiting_payment")
    try {
      await closePayment(own.order, await currentOrigin());
    } catch (problem) {
      // Closed already, or paid a moment ago. A payment for a cancelled order is not
      // lost: it is recorded, and an administrator is asked to look at it.
      console.error("The payment page was not closed", problem);
    }
  const { error } = await own.supabase.rpc("cancel_order", {
    order_id: own.order.id,
  });
  return error ? failed(error) : done("Order cancelled.");
}

export async function payOrder(orderId: string): Promise<ActionState> {
  const own = await ownOrder(orderId);
  if (!own || !isSelling()) return noOrder;
  if (own.order.status !== "awaiting_payment")
    return { errors: ["This order no longer waits for a payment."] };
  const address = await paymentAddress(own.order);
  if (address) redirect(address);
  return {
    errors: [
      "The payment page did not open. Try again, or cancel this order and start a new one.",
    ],
  };
}

// Stands in for the payment service's own page, which would send these messages itself.
export async function pretendPayment(
  orderId: string,
  isPaid: boolean,
): Promise<ActionState> {
  const own = await ownOrder(orderId);
  if (!own || paymentMode() !== "pretend") return noOrder;
  if (own.order.status !== "awaiting_payment")
    return { errors: ["This order no longer waits for a payment."] };
  if (!isPaid) {
    await pretendEvent("payment_failed", own.order);
    return { errors: ["The pretend payment failed. You can try again."] };
  }
  await pretendEvent("payment_succeeded", own.order);
  revalidatePath("/", "layout");
  redirect(`/buyer/orders/${own.order.id}`);
}

// Administrators ----------------------------------------------------------------------------

export async function saveOffer(
  listingId: string,
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const { supabase } = await requireAdmin();
  const id = idSchema.safeParse(listingId);
  const input = offerSchema.safeParse(Object.fromEntries(form));
  if (!id.success) return invalid(id.error);
  if (!input.success) return invalid(input.error);
  const { reason, ...offer } = input.data;
  const { error } = await supabase.rpc("admin_save_offer", {
    listing: id.data,
    input: offer,
    reason,
  });
  return error ? failed(error) : done("Selling details saved.");
}

export async function setOrderStatus(
  orderId: string,
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const { supabase } = await requireAdmin();
  const id = idSchema.safeParse(orderId);
  const input = orderStepSchema.safeParse(Object.fromEntries(form));
  if (!id.success) return invalid(id.error);
  if (!input.success) return invalid(input.error);
  const { error } = await supabase.rpc("admin_set_order_status", {
    order_id: id.data,
    status: input.data.choice,
    reason: input.data.reason,
    tracking: input.data.tracking ?? undefined,
  });
  return error ? failed(error) : done("Status changed.");
}

export async function refundOrder(
  orderId: string,
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const { supabase } = await requireAdmin();
  const id = idSchema.safeParse(orderId);
  const reason = reasonSchema.safeParse(form.get("reason"));
  if (!id.success) return invalid(id.error);
  if (!reason.success) return invalid(reason.error);
  if (!isSelling())
    return { errors: ["Payments are off, so nothing can be refunded here."] };
  const { error } = await supabase.rpc("admin_request_refund", {
    order_id: id.data,
    reason: reason.data,
  });
  if (error) return failed(error);
  const { data: order, error: readError } = await supabase
    .from("orders")
    .select(paymentColumns)
    .eq("id", id.data)
    .single();
  if (readError) return failed(readError);
  try {
    return done(
      (await refundPayment(order)) === "done"
        ? "Order refunded."
        : "Refund started. The order changes when the payment service confirms it.",
    );
  } catch (problem) {
    console.error("Refund not confirmed", problem);
  }
  revalidatePath("/", "layout");
  return {
    errors: [
      "The payment service did not accept the refund. Check it there before you try again.",
    ],
  };
}

export async function settleOrder(
  orderId: string,
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const { supabase } = await requireAdmin();
  const id = idSchema.safeParse(orderId);
  const reason = reasonSchema.safeParse(form.get("reason"));
  if (!id.success) return invalid(id.error);
  if (!reason.success) return invalid(reason.error);
  const { error } = await supabase.rpc("admin_settle_order", {
    order_id: id.data,
    reason: reason.data,
  });
  return error ? failed(error) : done("Marked as solved.");
}
