import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const ogSize = { width: 1200, height: 630 };
export const ogAlt = "Manoj, 9 PM, Thrissur. 124.300 g on his bench. Otto is a gold ledger both sides sign.";

const INK = "#1C140B";
const INK_2 = "#5F574D";
const GROUND = "#F6F3EE";

/** A PNG as a data URL, for an <img> in the share card. */
function png(bytes: Buffer): string {
  return `data:image/png;base64,${bytes.toString("base64")}`;
}

/**
 * The share card, made from the landing page's first screen: the headline in Anek, one line
 * saying what Otto is in Geist, and the hero painting on the page ground. next/og reads neither
 * variable fonts nor WebP, so the fonts and the painting are static copies (assets/og/README.md).
 */
export async function ottoShareImage() {
  // Literal paths, so the build traces only these files.
  const [anek, geist, owlPng, heroPng] = await Promise.all([
    readFile(join(process.cwd(), "assets/og/AnekLatin-SemiBold.ttf")),
    readFile(join(process.cwd(), "assets/og/Geist-Regular.ttf")),
    readFile(join(process.cwd(), "public/otto.png")),
    readFile(join(process.cwd(), "assets/og/hero-scale.png")),
  ]);
  const owl = png(owlPng);
  const hero = png(heroPng);

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", background: GROUND, color: INK, fontFamily: "Geist" }}>
        {/* The painting sits on the ground at the right, whole, never cropped. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={hero} width={540} height={360} alt="" style={{ position: "absolute", right: 30, top: 170 }} />

        <div style={{ position: "absolute", left: 72, top: 56, display: "flex", alignItems: "center", gap: 14 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={owl} width={48} height={44} alt="" />
          <div style={{ display: "flex", fontFamily: "Anek", fontSize: 38, letterSpacing: -0.5 }}>Otto</div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", height: "100%", padding: "64px 0 0 72px" }}>
          <div style={{ display: "flex", fontFamily: "Anek", fontSize: 58, lineHeight: 1.08, letterSpacing: -1.2, color: INK_2 }}>Manoj, 9 PM, Thrissur.</div>
          <div style={{ display: "flex", fontFamily: "Anek", fontSize: 58, lineHeight: 1.08, letterSpacing: -1.2 }}>124.300{"\u202F"}g on his bench.</div>
          <div style={{ display: "flex", marginTop: 28, fontSize: 30, lineHeight: 1.35, color: INK_2 }}>Otto is a gold ledger both sides sign.</div>
        </div>
      </div>
    ),
    {
      ...ogSize,
      fonts: [
        { name: "Geist", data: geist, weight: 400, style: "normal" },
        { name: "Anek", data: anek, weight: 600, style: "normal" },
      ],
    },
  );
}
