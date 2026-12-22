import type { Metadata } from "next";
import { NoticePage } from "@/components/ui/notice-page";

export const metadata: Metadata = {
  title: "Contact",
  robots: { index: false },
};

export default function ContactPage() {
  return (
    <NoticePage
      title="Contact details are not available yet"
      intro="The site is still being built, so there is no public email address, phone number or contact form. They will appear here before launch."
    />
  );
}
