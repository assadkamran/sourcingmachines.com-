"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { addImage, removeImage, updateImage } from "@/features/listings/manage";
import { warnSameProduct } from "@/features/listings/same-product";
import {
  type ActionState,
  failed,
  invalid,
  notSaved,
} from "@/lib/actions/result";
import { getMemberships, requireUser } from "@/lib/auth/session";
import {
  idSchema,
  listingAddresses,
  listingSchema,
} from "@/lib/validation/admin";

// Owners and members of an approved company manage its listings. Each action checks
// that, then the database checks it again. Publishing is not possible here: the
// only statuses a supplier can ask for are in the lists below.

const refused: ActionState = {
  errors: ["You can only change listings of your own approved company."],
};

async function activeCompanies() {
  return (await getMemberships()).filter(({ status }) => status === "approved");
}

async function findOwnListing(listingId: string) {
  const { supabase } = await requireUser("/supplier/listings");
  const id = idSchema.safeParse(listingId);
  if (!id.success) return { supabase, listing: null };
  const [companies, { data }] = await Promise.all([
    activeCompanies(),
    supabase
      .from("listings")
      .select("id, organization_id, status")
      .eq("id", id.data)
      .maybeSingle(),
  ]);
  const isOwn = companies.some(
    (company) => company.id === data?.organization_id,
  );
  return { supabase, listing: isOwn ? data : null };
}

function done(result: ActionState): ActionState {
  if (result.success) revalidatePath("/", "layout");
  return result;
}

// The web address is made here, so it is not part of a supplier's input.
const parseListing = (form: FormData) =>
  listingSchema.safeParse({ ...Object.fromEntries(form), slug: "" });

export async function createOwnListing(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const { supabase } = await requireUser("/supplier/listings");
  const organizationId = form.get("organization_id");
  const company = (await activeCompanies()).find(
    ({ id }) => id === organizationId,
  );
  if (!company) return refused;
  const input = parseListing(form);
  if (!input.success) return invalid(input.error);
  const warning = await warnSameProduct(supabase, {
    organizationId: company.id,
    product: input.data,
    form,
    message:
      "You already have this product. Nothing was saved. Open it to change it, or save this one anyway if it is another machine.",
    path: "/supplier/listings",
  });
  if (warning) return warning;

  const insert = (slug: string) =>
    supabase
      .from("listings")
      .insert({ ...input.data, slug, organization_id: company.id })
      .select("id")
      .single();
  const [first, ...others] = listingAddresses(input.data.title, company.name);
  let result = await insert(first!);
  for (const address of others)
    if (result.error?.code === "23505") result = await insert(address);
  if (result.error) return failed(result.error);
  revalidatePath("/", "layout");
  redirect(`/supplier/listings/${result.data.id}`);
}

export async function updateOwnListing(
  listingId: string,
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const { supabase, listing } = await findOwnListing(listingId);
  if (!listing) return refused;
  const input = parseListing(form);
  if (!input.success) return invalid(input.error);
  const isSubmitting = form.get("intent") === "submit";

  // Undefined is left out of the request, so the address stays as it is.
  const details = { ...input.data, slug: undefined };
  const { data, error } = await supabase
    .from("listings")
    .update(isSubmitting ? { ...details, status: "submitted" } : details)
    .eq("id", listing.id)
    .in("status", ["draft", "rejected"])
    .select("id")
    .maybeSingle();
  if (error) return failed(error);
  if (!data) return notSaved;
  return done({
    success: isSubmitting ? "Sent for review." : "Listing saved.",
  });
}

export async function changeOwnListingStatus(
  listingId: string,
  status: "draft" | "archived",
): Promise<ActionState> {
  const { supabase, listing } = await findOwnListing(listingId);
  if (!listing) return refused;
  const next = z.enum(["draft", "archived"]).safeParse(status);
  if (!next.success) return notSaved;
  const { data, error } = await supabase
    .from("listings")
    .update({ status: next.data })
    .eq("id", listing.id)
    // Still what the person saw: an admin may have decided in the meantime.
    .eq("status", listing.status)
    .select("id")
    .maybeSingle();
  if (error) return failed(error);
  if (!data) return notSaved;
  return done({
    success:
      next.data === "draft" ? "Moved back to draft." : "Listing archived.",
  });
}

export async function addOwnImage(
  listingId: string,
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const { supabase, listing } = await findOwnListing(listingId);
  return listing ? done(await addImage(supabase, listing.id, form)) : refused;
}

async function ownsImage(listingId: string, imageId: string) {
  const { supabase, listing } = await findOwnListing(listingId);
  const id = idSchema.safeParse(imageId);
  if (!listing || !id.success) return null;
  const { data } = await supabase
    .from("listing_images")
    .select("id")
    .eq("id", id.data)
    .eq("listing_id", listing.id)
    .maybeSingle();
  return data ? supabase : null;
}

export async function updateOwnImage(
  listingId: string,
  imageId: string,
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const supabase = await ownsImage(listingId, imageId);
  return supabase ? done(await updateImage(supabase, imageId, form)) : refused;
}

export async function removeOwnImage(
  listingId: string,
  imageId: string,
): Promise<ActionState> {
  const supabase = await ownsImage(listingId, imageId);
  return supabase ? done(await removeImage(supabase, imageId)) : refused;
}
