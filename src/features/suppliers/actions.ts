"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { type ActionState, failed, invalid } from "@/lib/actions/result";
import { requireUser } from "@/lib/auth/session";
import { claimSchema, invitationSchema } from "@/lib/validation/account";
import { idSchema } from "@/lib/validation/admin";
import { notOwner, requireOwner } from "./owner";

// Each action checks the person's role in this company, then the database checks
// it again. Ids bound to a form are input like any other.

function done(success: string): ActionState {
  revalidatePath("/", "layout");
  return { success };
}

export async function inviteMember(
  organizationId: string,
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const { supabase, isOwner } = await requireOwner(organizationId);
  if (!isOwner) return notOwner;
  const input = invitationSchema.safeParse(Object.fromEntries(form));
  if (!input.success) return invalid(input.error);
  const { error } = await supabase.rpc("invite_member", {
    organization_id: organizationId,
    email: input.data.email,
    member_role: input.data.role,
  });
  return error
    ? failed(error)
    : done("Invitation saved. We do not email it, so tell them yourself.");
}

export async function cancelInvitation(
  organizationId: string,
  invitationId: string,
): Promise<ActionState> {
  const { supabase, isOwner } = await requireOwner(organizationId);
  if (!isOwner) return notOwner;
  const id = idSchema.safeParse(invitationId);
  if (!id.success) return invalid(id.error);
  const { error } = await supabase.rpc("cancel_invitation", {
    invitation_id: id.data,
  });
  return error ? failed(error) : done("Invitation cancelled.");
}

export async function setMemberRole(
  organizationId: string,
  userId: string,
  role: "owner" | "member",
): Promise<ActionState> {
  const { supabase, isOwner } = await requireOwner(organizationId);
  if (!isOwner) return notOwner;
  const id = idSchema.safeParse(userId);
  const newRole = invitationSchema.shape.role.safeParse(role);
  if (!id.success) return invalid(id.error);
  if (!newRole.success) return invalid(newRole.error);
  const { error } = await supabase.rpc("change_member", {
    organization_id: organizationId,
    user_id: id.data,
    member_role: newRole.data,
  });
  return error ? failed(error) : done("Role changed.");
}

export async function removeMember(
  organizationId: string,
  userId: string,
): Promise<ActionState> {
  const { supabase, isOwner } = await requireOwner(organizationId);
  if (!isOwner) return notOwner;
  const id = idSchema.safeParse(userId);
  if (!id.success) return invalid(id.error);
  const { error } = await supabase.rpc("change_member", {
    organization_id: organizationId,
    user_id: id.data,
    // The database reads "no role" as "remove".
    member_role: null as unknown as "member",
  });
  return error ? failed(error) : done("Person removed.");
}

export async function leaveCompany(
  organizationId: string,
): Promise<ActionState> {
  const { supabase, user } = await requireUser("/supplier/dashboard");
  const id = idSchema.safeParse(organizationId);
  if (!id.success) return invalid(id.error);
  const { error } = await supabase.rpc("change_member", {
    organization_id: id.data,
    user_id: user.id,
    member_role: null as unknown as "member",
  });
  if (error) return failed(error);
  revalidatePath("/", "layout");
  redirect("/account");
}

export async function answerInvitation(
  invitationId: string,
  accept: boolean,
): Promise<ActionState> {
  const { supabase } = await requireUser("/account");
  const id = idSchema.safeParse(invitationId);
  if (!id.success) return invalid(id.error);
  const { error } = await supabase.rpc("answer_invitation", {
    invitation_id: id.data,
    accept: accept === true,
  });
  if (error) return failed(error);
  revalidatePath("/", "layout");
  if (accept === true) redirect("/supplier/dashboard");
  return { success: "Invitation declined." };
}

export async function claimCompany(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const { supabase } = await requireUser("/supplier/claim");
  const input = claimSchema.safeParse(Object.fromEntries(form));
  if (!input.success) return invalid(input.error);
  const { data, error } = await supabase.rpc("claim_company", {
    code: input.data.code,
  });
  if (error) return failed(error);
  revalidatePath("/", "layout");
  redirect(`/supplier/company/${data}`);
}
