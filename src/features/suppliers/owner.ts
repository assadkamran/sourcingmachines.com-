import "server-only";
import type { ActionState } from "@/lib/actions/result";
import { getMemberships, requireUser } from "@/lib/auth/session";
import { idSchema } from "@/lib/validation/admin";

// For actions on a company. The database checks the role again.
export async function requireOwner(organizationId: string) {
  const { supabase } = await requireUser("/supplier/dashboard");
  const id = idSchema.safeParse(organizationId);
  const isOwner =
    id.success &&
    (await getMemberships()).some(
      (company) => company.id === id.data && company.role === "owner",
    );
  return { supabase, isOwner };
}

export const notOwner: ActionState = {
  errors: ["Only an owner of this company can do this."],
};
