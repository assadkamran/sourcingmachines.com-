import Link from "next/link";
import { ActionForm } from "@/components/forms/action-form";
import {
  formatDay,
  linkStyles,
  PageHeading,
  Panel,
} from "@/components/ui/panels";
import { setFavorite, setFollow } from "@/features/suppliers/buyer-actions";
import { requireUser } from "@/lib/auth/session";
import { countryName, formatLocation } from "@/lib/utils/format-listing";

export const metadata = { title: "Your suppliers" };

const fields =
  "organization_id, created_at, organizations(slug, name, city, province, country_code, status)";

export default async function BuyerSuppliersPage() {
  const { supabase } = await requireUser("/buyer/suppliers");
  const [favorites, follows] = await Promise.all([
    supabase
      .from("supplier_favorites")
      .select(fields)
      .order("created_at", { ascending: false }),
    supabase
      .from("supplier_follows")
      .select(fields)
      .order("created_at", { ascending: false }),
  ]);
  if (favorites.error ?? follows.error) throw favorites.error ?? follows.error;
  const followed = follows.data!.map(({ organization_id }) => organization_id);
  const latest = await supabase
    .from("listings")
    .select("id, slug, title, published_at, organizations!inner(name, status)")
    .in("organization_id", followed)
    .eq("status", "approved")
    .eq("organizations.status", "approved")
    .order("published_at", { ascending: false })
    .limit(10);
  if (latest.error) throw latest.error;

  const lists = [
    {
      title: "Favorites",
      intro: "Suppliers you saved to find again.",
      empty: "No favorites yet. Open a supplier and choose Favorite supplier.",
      rows: favorites.data!,
      action: setFavorite,
      undo: "Remove from favorites",
    },
    {
      title: "Following",
      intro:
        "You get a notification when they publish a new product. The newest are listed below.",
      empty: "You do not follow anyone yet.",
      rows: follows.data!,
      action: setFollow,
      undo: "Unfollow",
    },
  ];

  return (
    <>
      <PageHeading
        title="Your suppliers"
        parent={{ href: "/buyer/dashboard", label: "Buying" }}
      />
      <p className="mb-6 text-ink-soft">
        Only you can see these lists. Suppliers do not see who saves or follows
        them.
      </p>
      <div className="grid items-start gap-6 lg:grid-cols-2">
        {lists.map(({ title, intro, empty, rows, action, undo }) => (
          <Panel key={title} title={title} intro={intro}>
            {rows.length === 0 ? (
              <p>{empty}</p>
            ) : (
              <ul className="divide-y divide-line border-y border-line">
                {rows.map(({ organization_id, organizations: supplier }) => (
                  <li
                    key={organization_id}
                    className="flex flex-wrap items-center justify-between gap-3 py-4"
                  >
                    <div className="min-w-0">
                      {/* Hidden from this list's owner while it is not public. */}
                      {supplier?.status === "approved" ? (
                        <>
                          <Link
                            href={`/suppliers/${supplier.slug}`}
                            className={`${linkStyles} break-words`}
                          >
                            {supplier.name}
                          </Link>
                          <p className="text-ink-soft">
                            {formatLocation({
                              city: supplier.city,
                              province: supplier.province,
                              country: countryName(supplier.country_code),
                            })}
                          </p>
                        </>
                      ) : (
                        <p>A supplier that is not public now</p>
                      )}
                    </div>
                    <ActionForm
                      action={action.bind(null, organization_id, false)}
                      submitLabel={undo}
                      variant="outline"
                    />
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        ))}
        <div className="lg:col-span-2">
          <Panel title="New from suppliers you follow">
            {latest.data.length === 0 ? (
              <p>Nothing to show yet.</p>
            ) : (
              <ul className="divide-y divide-line border-y border-line">
                {latest.data.map((listing) => (
                  <li
                    key={listing.id}
                    className="flex flex-wrap justify-between gap-x-6 gap-y-1 py-3"
                  >
                    <Link
                      href={`/machines/${listing.slug}`}
                      className={`${linkStyles} min-w-0 break-words`}
                    >
                      {listing.title}
                    </Link>
                    <span className="text-ink-soft">
                      {listing.organizations.name}
                      {listing.published_at &&
                        `, ${formatDay(listing.published_at)}`}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}
