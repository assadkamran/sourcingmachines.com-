import type { Metadata } from "next";
import localFont from "next/font/local";
import { pageMetadata, siteName, siteUrl } from "@/lib/seo";
import "./globals.css";

const archivo = localFont({
  src: "./fonts/archivo-latin.woff2",
  variable: "--font-archivo",
  weight: "100 900",
  declarations: [{ prop: "font-stretch", value: "62% 125%" }],
});

const { openGraph, twitter } = pageMetadata({
  title: siteName,
  description: "Industrial machinery from suppliers in China.",
  path: "/",
});

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "SourcingMachines: industrial machinery from China",
    template: "%s | SourcingMachines",
  },
  description:
    "A marketplace being built to help international buyers find industrial machinery from suppliers in China and request quotes.",
  // Pages with their own sharing text replace this.
  openGraph: { ...openGraph, url: undefined },
  twitter,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={archivo.variable}>
      <body className="flex min-h-dvh flex-col antialiased">{children}</body>
    </html>
  );
}
