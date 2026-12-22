import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ProfileForm } from "@/components/account/profile-form";
import { ActionForm } from "@/components/forms/action-form";
import {
  SelectField,
  TextAreaField,
  TextField,
} from "@/components/forms/fields";
import { ListingCard } from "@/components/listings/listing-card";
import { buttonStyles } from "@/components/ui/button-styles";
import { linkStyles, Panel } from "@/components/ui/panels";
import { getListingBySlug } from "@/features/listings/queries";
import type { Listing } from "@/features/listings/types";
import { sendRfq } from "@/features/rfqs/actions";
import { getMemberships, getSession } from "@/lib/auth/session";
import { countries } from "@/lib/utils/countries";
import { withNext } from "@/lib/validation/account";

export async function generateMetadata({
  params,
}: PageProps<"/machines/[slug]/request-quote">): Promise<Metadata> {
  const { slug } = await params;
  const listing = await getListingBySlug(slug);
  if (!listing) notFound();
  return {
    title: `Request a quote: ${listing.title}`,
    robots: { index: false },
  };
}

export const instant = false;

export default async function RequestQuotePage({
  params,
}: PageProps<"/machines/[slug]/request-quote">) {
  const { slug } = await params;
  const listing = await getListingBySlug(slug);
  if (!listing) notFound();

  return (
    <div className="bg-shop">
      <div className="page-width grid items-start gap-10 py-12 lg:grid-cols-[1.5fr_1fr] lg:gap-16 lg:py-16">
        <div className="grid min-w-0 gap-6">
          <div>
            <h1 className="text-4xl leading-tight font-bold tracking-tight text-balance">
              Request a quote
            </h1>
            <p className="mt-3 max-w-[56ch] text-lg leading-relaxed text-ink-soft">
              Your request goes only to {listing.supplierName}, the supplier of
              this machine.
            </p>
          </div>
          {listing.isDemo && (
            <p className="border-l-4 border-signal bg-white px-4 py-3">
              This is a fictional demo listing, so there is no machine to buy. A
              request is saved as a test.
            </p>
          )}
          <Suspense fallback={<p role="status">Loading the form</p>}>
            <RequestForm listing={listing} />
          </Suspense>
        </div>
        <div className="max-w-md lg:max-w-none">
          <ListingCard listing={listing} headingLevel="h2" showAction={false} />
        </div>
      </div>
    </div>
  );
}

async function RequestForm({ listing }: { listing: Listing }) {
  const here = `/machines/${listing.slug}/request-quote`;
  const { supabase, user } = await getSession();
  if (!user)
    return (
      <Panel
        title="Sign in to send a request"
        intro="You need an account so the supplier can answer you and you can follow the conversation. You will come back to this form afterwards."
      >
        <div className="flex flex-wrap gap-3">
          <Link
            href={withNext("/auth/sign-in", here)}
            className={buttonStyles("machine")}
          >
            Sign in
          </Link>
          <Link
            href={withNext("/auth/sign-up", here)}
            className={buttonStyles("outline")}
          >
            Create an account
          </Link>
        </div>
      </Panel>
    );

  const [companies, profile, open] = await Promise.all([
    getMemberships(),
    supabase
      .from("profiles")
      .select("full_name, company_name, country_code")
      .eq("id", user.id)
      .single(),
    supabase
      .from("rfqs")
      .select("id, reference")
      .eq("buyer_id", user.id)
      .eq("listing_id", listing.id)
      .in("status", ["open", "replied", "negotiating"])
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  if (profile.error ?? open.error) throw profile.error ?? open.error;

  if (companies.some(({ slug }) => slug === listing.supplierSlug))
    return (
      <Panel
        title="This is your own company's listing"
        intro="You can ask other suppliers for quotes, but not a company you belong to."
      >
        <Link href="/machines" className={buttonStyles("outline")}>
          Browse other machinery
        </Link>
      </Panel>
    );

  if (!profile.data.full_name || !profile.data.country_code)
    return (
      <Panel
        title="First, tell the supplier who you are"
        intro="Save your name and country, then fill in the request."
      >
        <ProfileForm profile={profile.data} />
      </Panel>
    );

  return (
    <>
      {open.data && (
        <p className="border-l-4 border-machine bg-white px-4 py-3">
          You already have a request for this machine:{" "}
          <Link href={`/buyer/rfqs/${open.data.id}`} className={linkStyles}>
            {open.data.reference}
          </Link>
          . You can still send another.
        </p>
      )}
      <Panel title="Your request">
        <ActionForm
          action={sendRfq.bind(null, listing.id)}
          submitLabel="Send request"
          pendingLabel="Sending"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              name="quantity"
              label="Quantity"
              type="number"
              inputMode="numeric"
              required
              min={1}
              max={100000}
              step={1}
              defaultValue={1}
            />
            <SelectField
              name="destination_country"
              label="Destination country"
              required
              defaultValue={profile.data.country_code}
            >
              {countries.map(({ code, name }) => (
                <option key={code} value={code}>
                  {name}
                </option>
              ))}
            </SelectField>
          </div>
          <TextField
            name="target_timeline"
            label="When do you need it?"
            required
            maxLength={200}
            hint="For example: by June, or within 3 months"
          />
          <TextAreaField
            name="message"
            label="Message to the supplier"
            required
            rows={6}
            maxLength={4000}
            hint="What you will use it for, options you need, and questions"
          />
          <p className="max-w-[60ch] text-ink-soft">
            The supplier will see your name, company and country with this
            request. We do not show them your email address. Administrators can
            read the conversation to give support.
          </p>
        </ActionForm>
      </Panel>
    </>
  );
}
