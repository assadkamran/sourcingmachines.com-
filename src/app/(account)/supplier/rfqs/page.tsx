import { redirect } from "next/navigation";
import { SelectField } from "@/components/forms/fields";
import { RfqFilter, rfqStatusOptions } from "@/components/rfqs/rfq-filter";
import { RfqTable } from "@/components/rfqs/rfq-table";
import { PageHeading, Pager, pageFrom } from "@/components/ui/panels";
import { listReceivedRfqs } from "@/features/rfqs/service";
import { getMemberships, requireUser } from "@/lib/auth/session";

export const metadata = { title: "Requests received" };

export default async function SupplierRfqsPage({
  searchParams,
}: PageProps<"/supplier/rfqs">) {
  const { supabase } = await requireUser("/supplier/rfqs");
  const companies = (await getMemberships()).filter(
    ({ status }) => status === "approved",
  );
  if (companies.length === 0) redirect("/supplier/dashboard");
  const params = await searchParams;
  const status = rfqStatusOptions.find((value) => value === params.status);
  const company = companies.find(({ id }) => id === params.company);
  const page = pageFrom(params.page);
  const { rfqs, total } = await listReceivedRfqs(
    supabase,
    company ? [company.id] : companies.map(({ id }) => id),
    { status, page },
  );

  return (
    <>
      <PageHeading title="Quote requests received" />
      <RfqFilter status={status}>
        {companies.length > 1 && (
          <SelectField
            name="company"
            label="Company"
            defaultValue={company?.id ?? ""}
          >
            <option value="">All your companies</option>
            {companies.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </SelectField>
        )}
      </RfqFilter>
      <RfqTable
        side="supplier"
        label="Quote requests received"
        rfqs={rfqs}
        emptyText={
          status
            ? "No requests match."
            : "None yet. Buyers can send requests from your published listings."
        }
      />
      <Pager
        page={page}
        total={total}
        path="/supplier/rfqs"
        params={{
          ...(company && { company: company.id }),
          ...(status && { status }),
        }}
      />
    </>
  );
}
