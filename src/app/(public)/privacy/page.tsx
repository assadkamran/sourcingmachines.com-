import type { Metadata } from "next";
import { NoticePage } from "@/components/ui/notice-page";

export const metadata: Metadata = {
  title: "Privacy policy",
  robots: { index: false },
};

export default function PrivacyPage() {
  return (
    <NoticePage
      title="Privacy policy"
      intro="This is a placeholder. The text has not been written and needs legal review before launch. This page will explain what personal data the site collects and why."
    />
  );
}
