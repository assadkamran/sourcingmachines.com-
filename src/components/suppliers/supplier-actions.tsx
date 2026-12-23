import Link from "next/link";
import { ActionForm } from "@/components/forms/action-form";
import { buttonStyles } from "@/components/ui/button-styles";
import { setFavorite, setFollow } from "@/features/suppliers/buyer-actions";
import { getMemberships, getSession } from "@/lib/auth/session";
import { withNext } from "@/lib/validation/account";

// Favorites and follows are private lists of the signed-in person.
export async function SupplierActions({
  supplier,
}: {
  supplier: { id: string; slug: string };
}) {
  const { supabase, user } = await getSession();
  if (!user) {
    const signIn = withNext("/auth/sign-in", `/suppliers/${supplier.slug}`);
    return (
      <>
        <Link href={signIn} className={buttonStyles("outline")}>
          Favorite supplier
        </Link>
        <Link href={signIn} className={buttonStyles("outline")}>
          Follow supplier
        </Link>
        <p className="text-ink-soft">
          Sign in to save, follow or ask for a quote.
        </p>
      </>
    );
  }

  const [companies, favorite, follow] = await Promise.all([
    getMemberships(),
    supabase
      .from("supplier_favorites")
      .select("organization_id")
      .eq("organization_id", supplier.id)
      .maybeSingle(),
    supabase
      .from("supplier_follows")
      .select("organization_id")
      .eq("organization_id", supplier.id)
      .maybeSingle(),
  ]);
  if (favorite.error ?? follow.error) throw favorite.error ?? follow.error;
  if (companies.some(({ id }) => id === supplier.id))
    return (
      <Link
        href={`/supplier/company/${supplier.id}`}
        className={buttonStyles("outline")}
      >
        Edit your company
      </Link>
    );

  return (
    <>
      <ActionForm
        action={setFavorite.bind(null, supplier.id, !favorite.data)}
        submitLabel={
          favorite.data ? "Remove from favorites" : "Favorite supplier"
        }
        variant="outline"
      />
      <ActionForm
        action={setFollow.bind(null, supplier.id, !follow.data)}
        submitLabel={follow.data ? "Unfollow supplier" : "Follow supplier"}
        variant="outline"
      />
      {(favorite.data || follow.data) && (
        <Link
          href="/buyer/suppliers"
          className="font-semibold underline decoration-line underline-offset-2 hover:decoration-ink"
        >
          Your suppliers
        </Link>
      )}
    </>
  );
}
