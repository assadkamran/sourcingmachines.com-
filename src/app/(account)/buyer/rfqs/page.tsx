import Link from "next/link";
import { RfqFilter, rfqStatusOptions } from "@/components/rfqs/rfq-filter";
import { RfqTable } from "@/components/rfqs/rfq-table";
import { buttonStyles } from "@/components/ui/button-styles";
import { PageHeading, Pager, pageFrom } from "@/components/ui/panels";
import { listSentRfqs } from "@/features/rfqs/service";
import { requireUser } from "@/lib/auth/session";

export const metadata = { title: "Requests you sent" };

export default async function BuyerRfqsPage({
  searchParams,
}: PageProps<"/buyer/rfqs">) {
  const { supabase } = await requireUser("/buyer/rfqs");
  const params = await searchParams;
  const status = rfqStatusOptions.find((value) => value === params.status);
  const page = pageFrom(params.page);
  const { rfqs, total } = await listSentRfqs(supabase, { status, page });

  return (
    <>
      <PageHeading title="Quote requests you sent">
        <Link href="/machines" className={buttonStyles("machine")}>
          Browse machinery
        </Link>
      </PageHeading>
      <RfqFilter status={status} />
      <RfqTable
        side="buyer"
        label="Quote requests you sent"
        rfqs={rfqs}
        emptyText={
          status
            ? "No requests match."
            : "You have not sent any. Open a machine and choose Request a quote."
        }
      />
      <Pager
        page={page}
        total={total}
        path="/buyer/rfqs"
        params={status ? { status } : {}}
      />
    </>
  );
}
