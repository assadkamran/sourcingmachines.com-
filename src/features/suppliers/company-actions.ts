"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cleanImage } from "@/features/listings/manage";
import {
  type ActionState,
  failed,
  invalid,
  notSaved,
} from "@/lib/actions/result";
import { requireUser } from "@/lib/auth/session";
import { idSchema, imageTypeOf, MAX_IMAGE_BYTES } from "@/lib/validation/admin";
import {
  companyFileSchema,
  companyLinkSchema,
  companySchema,
} from "@/lib/validation/company";
import type { Database } from "@/types/database";
import { notOwner, requireOwner } from "./owner";

const BUCKET = "supplier-files";

function done(success: string): ActionState {
  revalidatePath("/", "layout");
  return { success };
}

async function save(
  supabase: SupabaseClient<Database>,
  organizationId: string | null,
  form: FormData,
): Promise<ActionState & { id?: string }> {
  const input = companySchema.safeParse(Object.fromEntries(form));
  if (!input.success) return invalid(input.error);
  const { data, error } = await supabase.rpc("save_company", {
    // The database reads "no company" as "start a new draft".
    organization_id: organizationId as string,
    input: input.data,
  });
  return error ? failed(error) : { id: data };
}

export async function startApplication(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const { supabase } = await requireUser("/supplier/onboarding");
  const { id, ...state } = await save(supabase, null, form);
  if (!id) return state;
  revalidatePath("/", "layout");
  redirect(`/supplier/company/${id}`);
}

// Saves, and also submits when the second button was used.
export async function saveCompany(
  organizationId: string,
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const { supabase, isOwner } = await requireOwner(organizationId);
  if (!isOwner) return notOwner;
  const { id, ...state } = await save(supabase, organizationId, form);
  if (!id) return state;
  if (form.get("intent") !== "submit") return done("Company saved.");
  const { error } = await supabase.rpc("submit_company", {
    organization_id: organizationId,
  });
  if (!error) return done("Sent for review.");
  revalidatePath("/", "layout");
  return { errors: ["Your changes are saved.", ...failed(error).errors!] };
}

export async function submitCompany(
  organizationId: string,
): Promise<ActionState> {
  const { supabase, isOwner } = await requireOwner(organizationId);
  if (!isOwner) return notOwner;
  const { error } = await supabase.rpc("submit_company", {
    organization_id: organizationId,
  });
  return error ? failed(error) : done("Sent for review.");
}

export async function withdrawCompany(
  organizationId: string,
): Promise<ActionState> {
  const { supabase, isOwner } = await requireOwner(organizationId);
  if (!isOwner) return notOwner;
  const { error } = await supabase.rpc("withdraw_company", {
    organization_id: organizationId,
  });
  return error ? failed(error) : done("Back to draft.");
}

// Files ------------------------------------------------------------------------

export async function addCompanyFile(
  organizationId: string,
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const { supabase, isOwner } = await requireOwner(organizationId);
  if (!isOwner) return notOwner;
  const input = companyFileSchema.safeParse(Object.fromEntries(form));
  if (!input.success) return invalid(input.error);
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0)
    return { errors: ["Choose a file"] };
  if (file.size > MAX_IMAGE_BYTES)
    return { errors: ["The file is larger than 10 MB"] };

  const bytes = new Uint8Array(await file.arrayBuffer());
  const isPdf = new TextDecoder("latin1").decode(bytes.slice(0, 5)) === "%PDF-";
  let content: Uint8Array = bytes;
  if (!isPdf) {
    if (!imageTypeOf(bytes))
      return { errors: ["The file is not a JPEG, PNG, WebP or PDF"] };
    // Documents keep more detail, so small print stays readable.
    const image = await cleanImage(
      bytes,
      input.data.kind === "photo" ? 2000 : 3500,
    );
    if (!image)
      return {
        errors: ["The image is damaged or too large. Try another file"],
      };
    content = image;
  } else if (input.data.kind === "photo")
    return { errors: ["A photo must be a JPEG, PNG or WebP image"] };

  const path = `${organizationId}/${crypto.randomUUID()}.${isPdf ? "pdf" : "webp"}`;
  const upload = await supabase.storage.from(BUCKET).upload(path, content, {
    contentType: isPdf ? "application/pdf" : "image/webp",
  });
  if (upload.error) return failed({ message: upload.error.message });
  const { error } = await supabase
    .from("organization_files")
    .insert({ ...input.data, organization_id: organizationId, path });
  if (error) {
    await supabase.storage.from(BUCKET).remove([path]);
    return failed(error);
  }
  return done("File added.");
}

export async function removeCompanyFile(
  organizationId: string,
  fileId: string,
): Promise<ActionState> {
  const { supabase, isOwner } = await requireOwner(organizationId);
  if (!isOwner) return notOwner;
  const id = idSchema.safeParse(fileId);
  if (!id.success) return invalid(id.error);
  const { data, error } = await supabase
    .from("organization_files")
    .delete()
    .eq("id", id.data)
    .eq("organization_id", organizationId)
    .select("path")
    .maybeSingle();
  if (error) return failed(error);
  if (!data) return notSaved;
  // The record goes first: a file on record cannot be removed or replaced.
  const removal = await supabase.storage.from(BUCKET).remove([data.path]);
  if (removal.error) console.error("Supplier file not removed", removal.error);
  return done("File removed.");
}

export async function setFilePublic(
  organizationId: string,
  fileId: string,
  isPublic: boolean,
): Promise<ActionState> {
  const { supabase, isOwner } = await requireOwner(organizationId);
  if (!isOwner) return notOwner;
  const id = idSchema.safeParse(fileId);
  if (!id.success) return invalid(id.error);
  const { data, error } = await supabase
    .from("organization_files")
    .update({ wants_public: isPublic === true })
    .eq("id", id.data)
    .eq("organization_id", organizationId)
    .select("id")
    .maybeSingle();
  if (error) return failed(error);
  return data ? done(displayMessage(isPublic)) : notSaved;
}

const displayMessage = (isPublic: boolean) =>
  isPublic === true
    ? "An administrator checks it before it is public."
    : "This is private now.";

// Links ------------------------------------------------------------------------

export async function addCompanyLink(
  organizationId: string,
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const { supabase, isOwner } = await requireOwner(organizationId);
  if (!isOwner) return notOwner;
  const input = companyLinkSchema.safeParse(Object.fromEntries(form));
  if (!input.success) return invalid(input.error);
  const { error } = await supabase
    .from("organization_links")
    .insert({ ...input.data, organization_id: organizationId });
  if (error?.code === "23505")
    return { errors: ["This link is already in your list"] };
  return error ? failed(error) : done("Link added.");
}

export async function removeCompanyLink(
  organizationId: string,
  linkId: string,
): Promise<ActionState> {
  const { supabase, isOwner } = await requireOwner(organizationId);
  if (!isOwner) return notOwner;
  const id = idSchema.safeParse(linkId);
  if (!id.success) return invalid(id.error);
  const { data, error } = await supabase
    .from("organization_links")
    .delete()
    .eq("id", id.data)
    .eq("organization_id", organizationId)
    .select("id")
    .maybeSingle();
  if (error) return failed(error);
  return data ? done("Link removed.") : notSaved;
}

export async function setLinkPublic(
  organizationId: string,
  linkId: string,
  isPublic: boolean,
): Promise<ActionState> {
  const { supabase, isOwner } = await requireOwner(organizationId);
  if (!isOwner) return notOwner;
  const id = idSchema.safeParse(linkId);
  if (!id.success) return invalid(id.error);
  const { data, error } = await supabase
    .from("organization_links")
    .update({ wants_public: isPublic === true })
    .eq("id", id.data)
    .eq("organization_id", organizationId)
    .select("id")
    .maybeSingle();
  if (error) return failed(error);
  return data ? done(displayMessage(isPublic)) : notSaved;
}
