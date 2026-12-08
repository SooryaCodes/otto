import type { Metadata, Viewport } from "next";
import {
  Anek_Bangla,
  Anek_Devanagari,
  Anek_Latin,
  Anek_Malayalam,
  Anek_Tamil,
  Geist,
  Noto_Sans_Bengali,
  Noto_Sans_Devanagari,
  Noto_Sans_Malayalam,
  Noto_Sans_Tamil,
} from "next/font/google";
import { siteDescription, siteName, siteUrl } from "@/lib/site";
import "./globals.css";

const geist = Geist({ variable: "--font-geist", subsets: ["latin"] });
// Anek (Ek Type, made for Indian scripts): titles and the big figures, always at 600, so each loads as one
// static weight instead of the variable file with its width axis. Anek Latin is preloaded; each script's Anek
// loads only when a title in that script appears on the page.
const anek = Anek_Latin({ variable: "--font-anek", subsets: ["latin"], weight: "600" });
const anekMl = Anek_Malayalam({ variable: "--font-anek-ml", subsets: ["malayalam"], weight: "600", preload: false, adjustFontFallback: false });
const anekBn = Anek_Bangla({ variable: "--font-anek-bn", subsets: ["bengali"], weight: "600", preload: false, adjustFontFallback: false });
const anekDv = Anek_Devanagari({ variable: "--font-anek-dv", subsets: ["devanagari"], weight: "600", preload: false, adjustFontFallback: false });
const anekTa = Anek_Tamil({ variable: "--font-anek-ta", subsets: ["tamil"], weight: "600", preload: false, adjustFontFallback: false });
// Script fallbacks for the karigar pages. Not preloaded: a browser fetches one only when its script appears.
const notoMl = Noto_Sans_Malayalam({ variable: "--font-noto-ml", subsets: ["malayalam"], preload: false, adjustFontFallback: false });
const notoBn = Noto_Sans_Bengali({ variable: "--font-noto-bn", subsets: ["bengali"], preload: false, adjustFontFallback: false });
const notoDv = Noto_Sans_Devanagari({ variable: "--font-noto-dv", subsets: ["devanagari"], preload: false, adjustFontFallback: false });
const notoTa = Noto_Sans_Tamil({ variable: "--font-noto-ta", subsets: ["tamil"], preload: false, adjustFontFallback: false });

const fontVars = [geist, anek, anekMl, anekBn, anekDv, anekTa, notoMl, notoBn, notoDv, notoTa].map((f) => f.variable).join(" ");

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
