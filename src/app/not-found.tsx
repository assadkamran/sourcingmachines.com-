import Link from "next/link";
import { PublicShell } from "@/components/navigation/public-shell";
import { buttonStyles } from "@/components/ui/button-styles";
import { NoticePage } from "@/components/ui/notice-page";

export const metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <PublicShell>
      <NoticePage
        title="We can't find that page"
        intro="The address may be wrong, or the page may have moved. Try searching for the machine you need."
      >
        <Link href="/machines" className={buttonStyles("machine", "mt-8")}>
          Search machinery
        </Link>
      </NoticePage>
    </PublicShell>
  );
}
