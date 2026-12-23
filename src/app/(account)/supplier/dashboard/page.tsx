import Link from "next/link";
import { redirect } from "next/navigation";
import { Invitations } from "@/components/account/invitations";
import { RfqTable } from "@/components/rfqs/rfq-table";
import { buttonStyles } from "@/components/ui/button-styles";
import { linkStyles, PageHeading, Panel, Status } from "@/components/ui/panels";
import { listReceivedRfqs } from "@/features/rfqs/service";
import { getMemberships, requireUser } from "@/lib/auth/session";

export const metadata = { title: "Selling" };

const nextStep = {
  draft: "This draft is private. Finish it and send it for review.",
  changes_requested:
    "An administrator asked for changes. Open it to see what is needed.",
  pending:
    "An administrator will review this company. Until then it is not public.",
  approved: "This company is public.",
  rejected:
    "This company was not approved. Open it to see why and send it again.",
  suspended:
    "This company is suspended, so it is hidden and cannot be changed.",
};

export default async function SupplierDashboardPage() {
  const { supabase } = await requireUser("/supplier/dashboard");
  const companies = await getMemberships();
  if (companies.length === 0) redirect("/supplier/onboarding");

  const details = await Promise.all(
    companies.map(async (company) => {
      const [listings, rfqs] = await Promise.all([
        supabase
          .from("listings")
          .select("id", { count: "exact", head: true })
          .eq("organization_id", company.id),
        listReceivedRfqs(supabase, [company.id], { limit: 5 }),
      ]);
      if (listings.error) throw listings.error;
      return { ...company, listingCount: listings.count ?? 0, ...rfqs };
    }),
  );

  return (
    <>
      <PageHeading title="Selling" />
      <div className="grid gap-6">
        <Invitations />
        {details.map((company) => (
          <Panel
            key={company.id}
            title={company.name}
            intro={nextStep[company.status]}
          >
            <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
              <Status value={company.status} />
              <Link
                href={`/supplier/company/${company.id}`}
                className={linkStyles}
              >
                {company.role === "owner"
                  ? ["draft", "changes_requested", "rejected"].includes(
                      company.status,
                    )
                    ? "Continue your application"
                    : "Manage company and people"
                  : "View company"}
              </Link>
              {company.status === "approved" && (
                <Link
                  href={`/suppliers/${company.slug}`}
                  className={linkStyles}
                >
                  View public page
                </Link>
              )}
            </div>
            <p className="mt-4">
              Listings: {company.listingCount}.{" "}
              {company.status === "approved"
                ? null
                : "You can add listings when the company is approved."}
            </p>
            {(company.status === "approved" || company.listingCount > 0) && (
              <div className="mt-3 flex flex-wrap gap-3">
                <Link
                  href={`/supplier/listings?company=${company.id}`}
                  className={buttonStyles("outline")}
                >
                  View listings
                </Link>
                {company.status === "approved" && (
                  <Link
                    href={`/supplier/listings/new?company=${company.id}`}
                    className={buttonStyles("machine")}
                  >
                    Add listing
                  </Link>
                )}
              </div>
            )}
            {company.status === "approved" && (
              <>
                <h3 className="mt-6 mb-3 font-semibold">
                  Quote requests received
                </h3>
                <RfqTable
                  side="supplier"
                  label={`Quote requests received by ${company.name}`}
                  rfqs={company.rfqs}
                  emptyText="None yet."
                />
                {company.total > company.rfqs.length && (
                  <p className="mt-4">
                    <Link
                      href={`/supplier/rfqs?company=${company.id}`}
                      className={linkStyles}
                    >
                      See all {company.total} requests
                    </Link>
                  </p>
                )}
              </>
            )}
          </Panel>
        ))}
      </div>
    </>
  );
}
