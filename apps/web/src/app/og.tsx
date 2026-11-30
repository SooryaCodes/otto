import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const ogSize = { width: 1200, height: 630 };
export const ogAlt = "Otto. Gold moves on trust. We make it signed.";

/** The share card for Otto: the promise, the owl, and one weight signed by both sides. */
export async function ottoShareImage() {
  const owl = await readFile(join(process.cwd(), "public/otto.png"));
  const owlSrc = `data:image/png;base64,${owl.toString("base64")}`;

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: "#F6F3EE", color: "#1C140B" }}>
        <div style={{ display: "flex", height: 88 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 16, padding: "0 40px", background: "#1C140B", color: "#F6F3EE", fontSize: 40 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={owlSrc} width={48} height={44} alt="" />
            Otto
          </div>
          <div style={{ display: "flex", flex: 1, background: "#F3EAD6" }} />
          <div style={{ display: "flex", width: 160, background: "#A8812A" }} />
        </div>
        <div style={{ display: "flex", flexDirection: "column", flex: 1, justifyContent: "center", padding: "0 64px" }}>
          <div style={{ display: "flex", fontSize: 84, lineHeight: 1.02, letterSpacing: -3 }}>Gold moves on trust.</div>
          <div style={{ display: "flex", fontSize: 84, lineHeight: 1.02, letterSpacing: -3 }}>We make it signed.</div>
          <div style={{ display: "flex", marginTop: 28, fontSize: 30, color: "#5F574D" }}>Every gram of gold, signed by both sides.</div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 24, height: 120, padding: "0 64px", background: "#1C140B", color: "#F6F3EE" }}>
          <div style={{ display: "flex", fontSize: 56, letterSpacing: -1 }}>62.000 g</div>
          <div style={{ display: "flex", width: 14, height: 14, borderRadius: 7, background: "#3E7A55" }} />
          <div style={{ display: "flex", fontSize: 28, color: "rgba(246,243,238,0.8)" }}>Locked, signed by both</div>
        </div>
      </div>
    ),
    ogSize,
  );
}
