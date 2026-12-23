"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import {
  type ActionState,
  failed,
  invalid,
  notSaved,
} from "@/lib/actions/result";
import { addImage, removeImage, updateImage } from "@/features/listings/manage";
import { warnSameProduct } from "@/features/listings/same-product";
import { requireAdmin } from "@/lib/auth/admin";
import { siteUrl } from "@/lib/seo";
import {
  categorySchema,
  idSchema,
  listingActions,
  listingSchema,
  memberSchema,
  newOrganizationSchema,
  organizationActions,
  organizationSchema,
  ownerInviteSchema,
  reasonSchema,
  rfqStatuses,
  listingAddresses,
  slugify,
} from "@/lib/validation/admin";
import { seoSchema } from "@/lib/validation/article";

// Every action checks the admin again and validates its input, including the
// ids bound to the form. The database enforces the same rules once more.

function done(success: string): ActionState {
  // Everything, because public and supplier pages show the same records.
  revalidatePath("/", "layout");
  return { success };
}

function finish(result: ActionState): ActionState {
  return result.success ? done(result.success) : result;
}

// Listings ---------------------------------------------------------------------

export async function createListing(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const { supabase } = await requireAdmin();
  const owner = z
    .uuid("Choose the supplier that owns this listing")
    .safeParse(form.get("organization_id"));
  const input = listingSchema.safeParse(Object.fromEntries(form));
  const seo = seoSchema.safeParse(Object.fromEntries(form));
  if (!owner.success) return invalid(owner.error);
  if (!input.success) return invalid(input.error);
  if (!seo.success) return invalid(seo.error);

  const { data: supplier, error: supplierError } = await supabase
    .from("organizations")
    .select("name")
    .eq("id", owner.data)
    .single();
  if (supplierError) return failed(supplierError);
  const warning = await warnSameProduct(supabase, {
    organizationId: owner.data,
    product: input.data,
    form,
    message: `${supplier.name} already has this product. Nothing was saved. Open it to change it, or save this one anyway if it is another machine.`,
    path: "/admin/listings",
  });
  if (warning) return warning;

  const insert = (slug: string) =>
    supabase
      .from("listings")
      .insert({
        ...input.data,
        ...seo.data,
        slug,
        organization_id: owner.data,
      })
      .select("id")
      .single();
  // An address the administrator typed is used as it is, or refused when it is taken.
  const [first, ...others] = input.data.slug
    ? [input.data.slug]
    : listingAddresses(input.data.title, supplier.name);
  let result = await insert(first!);
  for (const address of others)
    if (result.error?.code === "23505") result = await insert(address);
  const { data, error } = result;
  if (error) return failed(error);
  revalidatePath("/admin", "layout");
  redirect(`/admin/listings/${data.id}`);
}

export async function updateListing(
  listingId: string,
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const { supabase } = await requireAdmin();
  const id = idSchema.safeParse(listingId);
  const input = listingSchema.safeParse(Object.fromEntries(form));
  if (!id.success) return invalid(id.error);
  if (!input.success) return invalid(input.error);
  if (!input.data.slug) return { errors: ["Web address is required"] };
  const seo = seoSchema.safeParse(Object.fromEntries(form));
  if (!seo.success) return invalid(seo.error);

  const { data, error } = await supabase
    .from("listings")
    .update({ ...input.data, ...seo.data })
    .eq("id", id.data)
    .select("id")
    .maybeSingle();
  if (error) return failed(error);
  return data ? done("Listing saved.") : notSaved;
}

// seenAt is the version on the admin's page. The database refuses the action if the
// supplier changed the listing since then.
export async function setListingStatus(
  listingId: string,
  seenAt: string,
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const { supabase } = await requireAdmin();
  const input = z
    .object({
      id: idSchema,
      seenAt: z.iso.datetime({ offset: true, local: true }),
      choice: z.enum(listingActions, { error: "Choose an action" }),
      reason: reasonSchema,
    })
    .safeParse({ ...Object.fromEntries(form), id: listingId, seenAt });
  if (!input.success) return invalid(input.error);

  const { error } = await supabase.rpc("admin_review_listing", {
    listing_id: input.data.id,
    seen_at: input.data.seenAt,
    action: input.data.choice,
    reason: input.data.reason,
  });
  return error ? failed(error) : done("Listing status changed.");
}

export async function setListingOwner(
  listingId: string,
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const { supabase } = await requireAdmin();
  const input = z
    .object({
      id: idSchema,
      choice: z.uuid("Choose the new supplier"),
      reason: reasonSchema,
    })
    .safeParse({ ...Object.fromEntries(form), id: listingId });
  if (!input.success) return invalid(input.error);

  const { error } = await supabase.rpc("admin_set_listing_owner", {
    listing_id: input.data.id,
    organization_id: input.data.choice,
    reason: input.data.reason,
  });
  return error ? failed(error) : done("Listing moved to the new supplier.");
}

export async function addListingImage(
  listingId: string,
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const { supabase } = await requireAdmin();
  return finish(await addImage(supabase, listingId, form));
}

export async function updateListingImage(
  imageId: string,
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const { supabase } = await requireAdmin();
  return finish(await updateImage(supabase, imageId, form));
}

export async function removeListingImage(
  imageId: string,
): Promise<ActionState> {
  const { supabase } = await requireAdmin();
  return finish(await removeImage(supabase, imageId));
}

// Suppliers --------------------------------------------------------------------

export async function createOrganization(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const { supabase } = await requireAdmin();
  const input = newOrganizationSchema.safeParse(Object.fromEntries(form));
  if (!input.success) return invalid(input.error);
  const slug = input.data.slug || slugify(input.data.name);
  if (!slug)
    return { errors: ["Enter a web address using letters or numbers"] };

  const { data, error } = await supabase
    .from("organizations")
    .insert({ ...input.data, slug })
    .select("id")
    .single();
  if (error) return failed(error);
  revalidatePath("/admin", "layout");
  redirect(`/admin/suppliers/${data.id}`);
}

export async function updateOrganization(
  organizationId: string,
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const { supabase } = await requireAdmin();
  const id = idSchema.safeParse(organizationId);
  const input = organizationSchema.safeParse(Object.fromEntries(form));
  if (!id.success) return invalid(id.error);
  if (!input.success) return invalid(input.error);
  const seo = seoSchema.safeParse(Object.fromEntries(form));
  if (!seo.success) return invalid(seo.error);

  const { data, error } = await supabase
    .from("organizations")
    .update({ ...input.data, ...seo.data })
    .eq("id", id.data)
    .select("id")
    .maybeSingle();
  if (error) return failed(error);
  return data ? done("Supplier saved.") : notSaved;
}

// seenAt is the version on the admin's page, as for listings.
export async function setOrganizationStatus(
  organizationId: string,
  seenAt: string,
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const { supabase } = await requireAdmin();
  const input = z
    .object({
      id: idSchema,
      seenAt: z.iso.datetime({ offset: true, local: true }),
      choice: z.enum(organizationActions, { error: "Choose an action" }),
      reason: reasonSchema,
    })
    .safeParse({ ...Object.fromEntries(form), id: organizationId, seenAt });
  if (!input.success) return invalid(input.error);

  const { error } = await supabase.rpc("admin_review_company", {
    organization_id: input.data.id,
    seen_at: input.data.seenAt,
    action: input.data.choice,
    reason: input.data.reason,
  });
  return error ? failed(error) : done("Supplier status changed.");
}

// Whether one file or link may be shown on the public page.
export async function reviewItem(
  itemType: "file" | "link",
  itemId: string,
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const { supabase } = await requireAdmin();
  const input = z
    .object({
      id: idSchema,
      itemType: z.enum(["file", "link"]),
      choice: z.enum(["approve", "refuse"], { error: "Choose a decision" }),
      reason: z.string().trim().max(2000).default(""),
    })
    .refine(({ choice, reason }) => choice === "approve" || reason, {
      error: "Give the supplier a reason for refusing",
    })
    .safeParse({ ...Object.fromEntries(form), id: itemId, itemType });
  if (!input.success) return invalid(input.error);
  const { error } = await supabase.rpc("admin_review_item", {
    item_type: input.data.itemType,
    item_id: input.data.id,
    approve: input.data.choice === "approve",
    reason: input.data.reason,
  });
  return error ? failed(error) : done("Decision saved.");
}

export async function setLicenseRule(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const { supabase } = await requireAdmin();
  const input = z
    .object({
      choice: z.enum(["required", "optional"], { error: "Choose a rule" }),
      reason: reasonSchema,
    })
    .safeParse(Object.fromEntries(form));
  if (!input.success) return invalid(input.error);
  const { error } = await supabase.rpc("admin_require_license", {
    required: input.data.choice === "required",
    reason: input.data.reason,
  });
  return error ? failed(error) : done("Setting saved.");
}

export async function setMember(
  organizationId: string,
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const { supabase } = await requireAdmin();
  const input = memberSchema
    .extend({ id: idSchema })
    .safeParse({ ...Object.fromEntries(form), id: organizationId });
  if (!input.success) return invalid(input.error);

  const { error } = await supabase.rpc("admin_set_member", {
    organization_id: input.data.id,
    email: input.data.email,
    member_role: input.data.role,
    reason: input.data.reason,
  });
  return error ? failed(error) : done("Membership saved.");
}

export async function removeMember(
  organizationId: string,
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const { supabase } = await requireAdmin();
  const input = z
    .object({
      id: idSchema,
      choice: z.uuid("Choose a member"),
      reason: reasonSchema,
    })
    .safeParse({ ...Object.fromEntries(form), id: organizationId });
  if (!input.success) return invalid(input.error);

  const { error } = await supabase.rpc("admin_remove_member", {
    organization_id: input.data.id,
    user_id: input.data.choice,
    reason: input.data.reason,
  });
  return error ? failed(error) : done("Member removed.");
}

export async function inviteOwner(
  organizationId: string,
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const { supabase } = await requireAdmin();
  const input = ownerInviteSchema
    .extend({ id: idSchema })
    .safeParse({ ...Object.fromEntries(form), id: organizationId });
  if (!input.success) return invalid(input.error);

  const { data: code, error } = await supabase.rpc("admin_invite_owner", {
    organization_id: input.data.id,
    email: input.data.email,
    reason: input.data.reason,
  });
  if (error) return failed(error);
  const origin = (await headers()).get("origin") ?? siteUrl;
  return {
    ...done(
      "Link made. Copy it now, it is not shown again. We do not email it, so send it to them yourself.",
    ),
    // After the "#", browsers keep it to themselves, so it is in no server log.
    link: `${origin}/supplier/claim#${code}`,
  };
}

export async function cancelOwnerInvite(
  organizationId: string,
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const { supabase } = await requireAdmin();
  const input = z
    .object({ id: idSchema, reason: reasonSchema })
    .safeParse({ ...Object.fromEntries(form), id: organizationId });
  if (!input.success) return invalid(input.error);

  const { error } = await supabase.rpc("admin_cancel_owner_invite", {
    organization_id: input.data.id,
    reason: input.data.reason,
  });
  return error ? failed(error) : done("Invitation cancelled.");
}

// Categories -------------------------------------------------------------------

export async function saveCategory(
  categoryId: string | null,
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const { supabase } = await requireAdmin();
  const id = idSchema.nullable().safeParse(categoryId);
  const input = categorySchema.safeParse(Object.fromEntries(form));
  if (!id.success) return invalid(id.error);
  if (!input.success) return invalid(input.error);
  const seo = seoSchema.safeParse(Object.fromEntries(form));
  if (!seo.success) return invalid(seo.error);
  const slug = input.data.slug || slugify(input.data.name);
  if (!slug)
    return { errors: ["Enter a web address using letters or numbers"] };

  if (input.data.parent_id) {
    const { data: parent } = await supabase
      .from("categories")
      .select("parent_id")
      .eq("id", input.data.parent_id)
      .maybeSingle();
    if (!parent || parent.parent_id || input.data.parent_id === id.data)
      return { errors: ["The parent must be another main category"] };
    if (id.data) {
      const { count } = await supabase
        .from("categories")
        .select("id", { count: "exact", head: true })
        .eq("parent_id", id.data);
      if (count)
        return {
          errors: [
            "This category has subcategories, so it must stay a main category",
          ],
        };
    }
  }

  const values = { ...input.data, ...seo.data, slug };
  const query = id.data
    ? supabase.from("categories").update(values).eq("id", id.data)
    : supabase.from("categories").insert(values);
  const { data, error } = await query.select("id").maybeSingle();
  if (error) return failed(error);
  if (!data) return notSaved;
  return done(id.data ? "Category saved." : "Category added.");
}

// Quote requests ---------------------------------------------------------------

export async function setRfqStatus(
  rfqId: string,
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const { supabase } = await requireAdmin();
  const input = z
    .object({
      id: idSchema,
      choice: z.enum(rfqStatuses, { error: "Choose a status" }),
      reason: reasonSchema,
    })
    .safeParse({ ...Object.fromEntries(form), id: rfqId });
  if (!input.success) return invalid(input.error);

  const { error } = await supabase.rpc("admin_set_rfq_status", {
    rfq_id: input.data.id,
    status: input.data.choice,
    reason: input.data.reason,
  });
  return error ? failed(error) : done("Quote request status changed.");
}
