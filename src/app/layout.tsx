import type { Metadata } from "next";
import { Cabin } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import { THEME_SCRIPT } from "@/lib/theme-script";
import "./globals.css";

// Cabin follows Gill Sans and Johnston, the lettering of British railway signs.
const cabin = Cabin({ subsets: ["latin"], axes: ["wdth"], variable: "--font-cabin" });

export const metadata: Metadata = {
  title: "Ben's Model Railway",
  description: "A 00 gauge model railway inspired by Cornwall and Devon. Drive a train round it in 3D and follow the build.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={cabin.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        <link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>🚂</text></svg>" />
      </head>
      <body>{children}<Analytics /></body>
    </html>
  );
}
