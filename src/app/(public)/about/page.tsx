import Link from "next/link";
import { buttonStyles } from "@/components/ui/button-styles";
import { NoticePage } from "@/components/ui/notice-page";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "About",
  description:
    "SourcingMachines is being built to help international buyers find industrial machinery from suppliers in China and start a clear quote conversation.",
  path: "/about",
});

export default function AboutPage() {
  return (
    <NoticePage
      title="A marketplace for machinery from China"
      intro="SourcingMachines is being built to help international buyers find industrial machinery from suppliers in China and start a clear quote conversation."
    >
      <div className="mt-6 max-w-[60ch] space-y-5 text-lg leading-relaxed text-ink-soft">
        <p>
          Suppliers will describe each machine, an administrator will review the
          listing, and buyers will send quote requests to the supplier who owns
          it. We will not take payments, arrange shipping or certify suppliers.
        </p>
        <p>
          This is a preview. Listings and suppliers marked as demo are
          fictional, and their pictures were computer-generated.
        </p>
      </div>
      <Link href="/machines" className={buttonStyles("machine", "mt-8")}>
        Browse all machinery
      </Link>
    </NoticePage>
  );
}
