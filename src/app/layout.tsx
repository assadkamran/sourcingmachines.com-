import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";

const archivo = localFont({
  src: "./fonts/archivo-latin.woff2",
  variable: "--font-archivo",
  weight: "100 900",
  declarations: [{ prop: "font-stretch", value: "62% 125%" }],
});

export const metadata: Metadata = {
  title: {
    default: "SourcingMachines: industrial machinery from China",
    template: "%s | SourcingMachines",
  },
  description:
    "A marketplace being built to help international buyers find industrial machinery from suppliers in China and request quotes.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={archivo.variable}>
      <body className="flex min-h-dvh flex-col antialiased">{children}</body>
    </html>
  );
}
