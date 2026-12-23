import { Suspense } from "react";
import { RecordPageView } from "@/components/analytics/visit-recorder";
import { PublicShell } from "@/components/navigation/public-shell";

export default function PublicLayout({ children }: LayoutProps<"/">) {
  return (
    <PublicShell>
      {children}
      <Suspense>
        <RecordPageView />
      </Suspense>
    </PublicShell>
  );
}
