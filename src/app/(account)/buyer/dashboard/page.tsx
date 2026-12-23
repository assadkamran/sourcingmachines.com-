import Link from "next/link";
import { Invitations } from "@/components/account/invitations";
import { ProfileForm } from "@/components/account/profile-form";
import { RfqTable } from "@/components/rfqs/rfq-table";
import { buttonStyles } from "@/components/ui/button-styles";
import { linkStyles, PageHeading, Panel } from "@/components/ui/panels";
import { OrderTable } from "@/components/orders/order-table";
import { listOwnOrders } from "@/features/orders/queries";
import { listSentRfqs } from "@/features/rfqs/service";
import { requireUser } from "@/lib/auth/session";

export const metadata = { title: "Buying" };

export default async function BuyerDashboardPage() {
  const { supabase, user } = await requireUser("/buyer/dashboard");
  const [{ data: profile, error }, { rfqs, total }, { orders }] =
    await Promise.all([
      supabase
        .from("profiles")
        .select("full_name, company_name, country_code")
        .eq("id", user.id)
        .single(),
      listSentRfqs(supabase, { limit: 5 }),
      listOwnOrders(supabase, user.id, { limit: 5 }),
    ]);
  if (error) throw error;

  return (
    <>
      <PageHeading title="Buying">
        <span className="flex flex-wrap gap-3">
          <Link href="/buyer/suppliers" className={buttonStyles("outline")}>
            Your suppliers
          </Link>
          <Link href="/machines" className={buttonStyles("machine")}>
            Browse machinery
          </Link>
        </span>
      </PageHeading>
      <div className="grid gap-6">
        <Invitations />
        {(!profile.full_name || !profile.country_code) && (
          <Panel
            title="Complete your profile"
            intro="You will need this before you can ask for quotes."
          >
            <div className="max-w-xl">
              <ProfileForm profile={profile} />
            </div>
          </Panel>
        )}
        {orders.length > 0 && (
          <section className="min-w-0">
            <h2 className="mb-4 text-xl font-bold">Your orders</h2>
            <OrderTable orders={orders} path="/buyer/orders" emptyText="" />
            <p className="mt-4">
              <Link href="/buyer/orders" className={linkStyles}>
                See all orders
              </Link>
            </p>
          </section>
        )}
        <section className="min-w-0">
          <h2 className="mb-4 text-xl font-bold">Quote requests you sent</h2>
          <RfqTable
            side="buyer"
            label="Quote requests you sent"
            rfqs={rfqs}
            emptyText="You have not sent any. Open a machine and choose Request a quote."
          />
          {total > rfqs.length && (
            <p className="mt-4">
              <Link href="/buyer/rfqs" className={linkStyles}>
                See all {total} requests
              </Link>
            </p>
          )}
        </section>
      </div>
    </>
  );
}
