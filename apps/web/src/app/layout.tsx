import type { Metadata, Viewport } from "next";
import { Geist, Instrument_Serif, Noto_Sans_Bengali, Noto_Sans_Devanagari, Noto_Sans_Malayalam, Noto_Sans_Tamil } from "next/font/google";
import { siteDescription, siteName, siteUrl } from "@/lib/site";
import "./globals.css";

const geist = Geist({ variable: "--font-geist", subsets: ["latin"] });
const instrument = Instrument_Serif({ variable: "--font-instrument", weight: "400", subsets: ["latin"] });
// Script fallbacks for the karigar pages. Not preloaded: a browser fetches one only when its script appears.
const notoMl = Noto_Sans_Malayalam({ variable: "--font-noto-ml", subsets: ["malayalam"], preload: false, adjustFontFallback: false });
const notoBn = Noto_Sans_Bengali({ variable: "--font-noto-bn", subsets: ["bengali"], preload: false, adjustFontFallback: false });
const notoDv = Noto_Sans_Devanagari({ variable: "--font-noto-dv", subsets: ["devanagari"], preload: false, adjustFontFallback: false });
const notoTa = Noto_Sans_Tamil({ variable: "--font-noto-ta", subsets: ["tamil"], preload: false, adjustFontFallback: false });

const fontVars = [geist, instrument, notoMl, notoBn, notoDv, notoTa].map((f) => f.variable).join(" ");

export const metadata: Metadata = {
  metadataBase: siteUrl(),
  title: { default: siteName, template: "%s · Otto" },
  description: siteDescription,
  applicationName: siteName,
  creator: "Zevora Labs",
  openGraph: { siteName, type: "website", locale: "en_IN" },
};

export const viewport: Viewport = {
  themeColor: "#F6F3EE",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${fontVars} h-full antialiased`}>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
