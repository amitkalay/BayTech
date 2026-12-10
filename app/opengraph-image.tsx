import { ImageResponse } from "next/og";

export const alt = "BayTech — The best engineering jobs, mapped";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", position: "relative", overflow: "hidden", padding: "58px 64px", color: "#1d1d1f", background: "#ffffff", fontFamily: "Arial, Helvetica, sans-serif" }}>
      <div style={{ position: "absolute", right: -80, top: -92, width: 570, height: 570, display: "flex", alignItems: "center", justifyContent: "center", border: "2px solid #d4f66a", borderRadius: "50%", background: "radial-gradient(circle, #c8ff0060 0 4%, #c8ff0024 5% 25%, transparent 62%)" }}>
        <div style={{ width: 420, height: 420, display: "flex", alignItems: "center", justifyContent: "center", border: "2px solid #c8ff00", borderRadius: "50%" }}>
          <div style={{ width: 260, height: 260, display: "flex", border: "2px dashed #9dbd35", borderRadius: "50%" }} />
        </div>
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 15 }}>
        <div style={{ width: 48, height: 48, display: "flex", flexWrap: "wrap", gap: 5, padding: 7, borderRadius: 13, background: "#1d1d1f" }}>
          <span style={{ width: 14, height: 14, display: "flex", borderRadius: 3, background: "#ffffff" }} />
          <span style={{ width: 14, height: 14, display: "flex", borderRadius: 3, background: "#bdbdc2" }} />
          <span style={{ width: 14, height: 14, display: "flex", borderRadius: 3, background: "#bdbdc2" }} />
          <span style={{ width: 14, height: 14, display: "flex", borderRadius: 3, background: "#c8ff00" }} />
        </div>
        <div style={{ display: "flex", alignItems: "baseline", fontSize: 32, fontWeight: 800, letterSpacing: -1.4 }}>baytech<span style={{ color: "#8db400" }}>.</span></div>
      </div>

      <div style={{ width: 790, display: "flex", flexDirection: "column", marginTop: 74 }}>
        <div style={{ display: "flex", color: "#526f00", fontSize: 17, fontWeight: 700, letterSpacing: 2.1 }}>EMPLOYER-DIRECT · CURATED DAILY</div>
        <div style={{ display: "flex", flexDirection: "column", marginTop: 18, fontSize: 76, lineHeight: .94, fontWeight: 800, letterSpacing: -4.8 }}>
          <span>The best engineering</span>
          <span style={{ display: "flex", alignItems: "flex-end" }}>jobs, mapped<span style={{ width: 18, height: 18, display: "flex", margin: "0 0 9px 8px", borderRadius: "50%", background: "#c8ff00" }} /></span>
        </div>
        <div style={{ display: "flex", marginTop: 30, color: "#626268", fontSize: 24, lineHeight: 1.35 }}>Published pay. Real office context. No reposts.</div>
      </div>

      <div style={{ position: "absolute", right: 64, bottom: 56, display: "flex", alignItems: "center", gap: 12, fontSize: 18, fontWeight: 700 }}>
        <span style={{ width: 12, height: 12, display: "flex", borderRadius: "50%", background: "#c8ff00", boxShadow: "0 0 0 7px #c8ff0030" }} />
        Live employer listings
      </div>
      <div style={{ position: "absolute", left: 64, right: 64, bottom: 41, height: 2, display: "flex", background: "#1d1d1f" }} />
    </div>,
    size,
  );
}
