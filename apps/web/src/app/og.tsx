import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const ogSize = { width: 1200, height: 630 };
export const ogAlt = "Know where all your gold is. Otto is the gold ledger for job-work workshops; the karigar's OK locks each weight.";

const INK = "#1C140B";
const INK_2 = "#5F574D";
const GROUND = "#F6F3EE";

/**
 * The share card, made from the landing page's first screen: the headline in Anek, one line saying
 * what Otto is in Geist, and the karigar at his bench on the right (the landing's own picture).
 * next/og reads neither variable fonts nor WebP, so the fonts and the photo are static copies
 * (assets/og/README.md).
 */
export async function ottoShareImage() {
  // Literal paths, so the build traces only these files.
  const [anek, geist, karigarJpg] = await Promise.all([
    readFile(join(process.cwd(), "assets/og/AnekLatin-SemiBold.ttf")),
    readFile(join(process.cwd(), "assets/og/Geist-Regular.ttf")),
    readFile(join(process.cwd(), "assets/og/karigar.jpg")),
  ]);
  const karigar = `data:image/jpeg;base64,${karigarJpg.toString("base64")}`;

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: GROUND, color: INK, fontFamily: "Geist" }}>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: 760, padding: "56px 64px 64px 72px" }}>
          <div style={{ display: "flex", fontFamily: "Anek", fontSize: 40, letterSpacing: -0.8 }}>Otto</div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", fontFamily: "Anek", fontSize: 100, lineHeight: 0.95, letterSpacing: -4 }}>Know where</div>
            <div style={{ display: "flex", fontFamily: "Anek", fontSize: 100, lineHeight: 0.95, letterSpacing: -4, marginTop: 6 }}>all your gold is.</div>
            <div style={{ display: "flex", marginTop: 36, fontSize: 30, lineHeight: 1.35, color: INK_2 }}>
              The gold ledger for job-work workshops. His OK locks the weight.
            </div>
          </div>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={karigar} width={440} height={630} alt="" />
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
