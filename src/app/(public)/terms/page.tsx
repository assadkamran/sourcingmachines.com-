import type { Metadata } from "next";
import { NoticePage } from "@/components/ui/notice-page";

export const metadata: Metadata = {
  title: "Terms of use",
  robots: { index: false },
};

export default function TermsPage() {
  return (
    <NoticePage
      title="Terms of use"
      intro="This is a placeholder. The text has not been written and needs legal review before launch. This page will set out the rules for using the site."
    />
  );
}
