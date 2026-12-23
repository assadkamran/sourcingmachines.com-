import Link from "next/link";
import { notFound } from "next/navigation";
import { PretendNotice } from "@/components/orders/order-facts";
import { OrderForm } from "@/components/orders/order-form";
import { buttonStyles } from "@/components/ui/button-styles";
import { linkStyles, PageHeading, Panel } from "@/components/ui/panels";
import { getListingBySlug } from "@/features/listings/queries";
import { startOrder } from "@/features/orders/actions";
import { paymentMode } from "@/lib/payments/provider";
import { getMemberships, requireUser } from "@/lib/auth/session";
import { countries } from "@/lib/utils/countries";

export const metadata = { title: "Buy" };

export default async function CheckoutPage({
  params,
}: PageProps<"/checkout/[slug]">) {
  const { slug } = await params;
  if (!/^[a-z0-9-]{1,120}$/.test(slug)) notFound();
  const { supabase, user } = await requireUser(`/checkout/${slug}`);
  const [listing, companies, profile] = await Promise.all([
    getListingBySlug(slug),
    getMemberships(),
    supabase
      .from("profiles")
      .select("full_name, company_name")
      .eq("id", user.id)
      .single(),
  ]);
  if (profile.error) throw profile.error;
  if (!listing) notFound();
  const { offer } = listing;
  const problem = !offer
    ? "This product cannot be bought here. You can ask the supplier for a quote."
    : companies.some((company) => company.slug === listing.supplierSlug)
      ? "This is a product of your own company, so you cannot buy it."
      : !offer.isAvailable
        ? "This product is sold out, or someone is paying for the last one. Try again in 40 minutes, or ask for a quote."
        : null;
  if (!offer || problem)
    return (
      <>
        <PageHeading title={listing.title} />
        <Panel title="Not for sale now" intro={problem ?? undefined}>
          <Link
            href={`/machines/${listing.slug}`}
            className={buttonStyles("outline")}
          >
            Back to the product
          </Link>
        </Panel>
      </>
    );

  return (
    <>
      <PageHeading title={`Buy: ${listing.title}`} />
      <div className="grid max-w-3xl gap-6">
        <PretendNotice />
        {paymentMode() === "stripe" && (
          <p>
            On the payment page, use the test card 4242 4242 4242 4242 with any
            later date and any code. Do not use a real card.
          </p>
        )}
        <p>
          <Link href={`/machines/${listing.slug}`} className={linkStyles}>
            Back to the product
          </Link>
        </p>
        <Panel
          title="Your order"
          intro="SourcingMachines sells this product to you. After this step it is held for you for 40 minutes while you pay."
        >
          <OrderForm
            action={startOrder.bind(null, listing.id)}
            offer={offer}
            countries={countries.filter(({ code }) =>
              offer.countries.includes(code),
            )}
            name={profile.data.full_name ?? ""}
            company={profile.data.company_name ?? ""}
            requestKey={crypto.randomUUID()}
          />
        </Panel>
        <Panel title="Before you buy">
          <dl className="grid gap-3 break-words [&_dt]:font-semibold">
            <div>
              <dt>Delivery time</dt>
              <dd>{offer.deliveryTime}</dd>
            </div>
            <div>
              <dt>Taxes and duties</dt>
              <dd>{offer.taxNote}</dd>
            </div>
            <div>
              <dt>Returns</dt>
              <dd className="whitespace-pre-line">{offer.returnsPolicy}</dd>
            </div>
          </dl>
        </Panel>
      </div>
    </>
  );
}
