import { ImageResponse } from "next/og";

export const runtime = "edge";
export const alt =
  "Bon Bon Chở Tết — Đêm Hội Hoa Đăng trên Hồ Gương (Bính Ngọ 2026 → Đinh Mùi 2027)";
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          background:
            "linear-gradient(160deg, #07060D 0%, #0E091A 52%, #140B1F 100%)",
          padding: "36px",
          position: "relative",
          fontFamily: "sans-serif",
          color: "#FFF6E5",
          overflow: "hidden",
        }}
      >
        {/* Warm nocturnal ambient radial lantern glow */}
        <div
          style={{
            position: "absolute",
            top: "-120px",
            left: "260px",
            width: "680px",
            height: "680px",
            borderRadius: "999px",
            background:
              "radial-gradient(circle, rgba(255,183,3,0.18) 0%, rgba(230,57,70,0.08) 45%, rgba(7,6,13,0) 75%)",
            display: "flex",
          }}
        />

        {/* Mirror lake bottom glow reflection */}
        <div
          style={{
            position: "absolute",
            bottom: "-140px",
            left: "180px",
            width: "840px",
            height: "320px",
            borderRadius: "999px",
            background:
              "radial-gradient(ellipse, rgba(255,209,102,0.16) 0%, rgba(255,107,43,0.06) 50%, rgba(7,6,13,0) 78%)",
            display: "flex",
          }}
        />

        {/* Outer nocturnal gold filigree frame */}
        <div
          style={{
            width: "100%",
            height: "100%",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "space-between",
            borderRadius: "28px",
            border: "2px solid rgba(255, 209, 102, 0.42)",
            background:
              "linear-gradient(180deg, rgba(16, 11, 28, 0.72) 0%, rgba(7, 6, 13, 0.88) 100%)",
            padding: "40px 56px",
            position: "relative",
          }}
        >
          {/* Top Eyebrow & Starlight Accents */}
          <div
            style={{
              width: "100%",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "12px",
                backgroundColor: "rgba(255, 183, 3, 0.14)",
                border: "1.5px solid rgba(255, 209, 102, 0.55)",
                borderRadius: "999px",
                padding: "10px 26px",
                fontSize: "20px",
                fontWeight: 700,
                letterSpacing: "2px",
                color: "#FFD166",
              }}
            >
              <span>ĐÊM HỘI HOA ĐĂNG • 2026 → 2027</span>
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "12px",
              }}
            >
              <div
                style={{
                  width: "10px",
                  height: "10px",
                  borderRadius: "999px",
                  backgroundColor: "#FFD166",
                  display: "flex",
                }}
              />
              <div
                style={{
                  width: "14px",
                  height: "14px",
                  borderRadius: "999px",
                  backgroundColor: "#FFB703",
                  display: "flex",
                }}
              />
              <div
                style={{
                  width: "10px",
                  height: "10px",
                  borderRadius: "999px",
                  backgroundColor: "#FF6B2B",
                  display: "flex",
                }}
              />
            </div>
          </div>

          {/* Center Hero Title + Glowing Lotus Lanterns */}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              textAlign: "center",
              gap: "18px",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "24px",
              }}
            >
              {/* Left Glowing Lotus Lantern SVG */}
              <svg
                width="74"
                height="74"
                viewBox="0 0 100 100"
                style={{ display: "flex" }}
              >
                <circle cx="50" cy="54" r="42" fill="rgba(255,183,3,0.16)" />
                <ellipse
                  cx="50"
                  cy="74"
                  rx="30"
                  ry="8"
                  fill="#FFB703"
                  opacity="0.35"
                />
                <path
                  d="M50 22 C40 36, 36 52, 50 68 C64 52, 60 36, 50 22 Z"
                  fill="#FFD166"
                />
                <path
                  d="M26 40 C30 56, 38 66, 50 68 C42 54, 38 44, 26 40 Z"
                  fill="#FF8C42"
                />
                <path
                  d="M74 40 C70 56, 62 66, 50 68 C58 54, 62 44, 74 40 Z"
                  fill="#FF8C42"
                />
                <path
                  d="M16 56 C26 66, 38 70, 50 70 C36 62, 28 58, 16 56 Z"
                  fill="#E63946"
                />
                <path
                  d="M84 56 C74 66, 62 70, 50 70 C64 62, 72 58, 84 56 Z"
                  fill="#E63946"
                />
                <circle cx="50" cy="50" r="8" fill="#FFFBF0" />
              </svg>

              <div
                style={{
                  display: "flex",
                  fontSize: "84px",
                  fontWeight: 900,
                  lineHeight: 1.04,
                  color: "#FFD166",
                  letterSpacing: "-1px",
                }}
              >
                Bon Bon Chở Tết
              </div>

              {/* Right Glowing Lotus Lantern SVG */}
              <svg
                width="74"
                height="74"
                viewBox="0 0 100 100"
                style={{ display: "flex" }}
              >
                <circle cx="50" cy="54" r="42" fill="rgba(255,183,3,0.16)" />
                <ellipse
                  cx="50"
                  cy="74"
                  rx="30"
                  ry="8"
                  fill="#FFB703"
                  opacity="0.35"
                />
                <path
                  d="M50 22 C40 36, 36 52, 50 68 C64 52, 60 36, 50 22 Z"
                  fill="#FFD166"
                />
                <path
                  d="M26 40 C30 56, 38 66, 50 68 C42 54, 38 44, 26 40 Z"
                  fill="#FF8C42"
                />
                <path
                  d="M74 40 C70 56, 62 66, 50 68 C58 54, 62 44, 74 40 Z"
                  fill="#FF8C42"
                />
                <path
                  d="M16 56 C26 66, 38 70, 50 70 C36 62, 28 58, 16 56 Z"
                  fill="#E63946"
                />
                <path
                  d="M84 56 C74 66, 62 70, 50 70 C64 62, 72 58, 84 56 Z"
                  fill="#E63946"
                />
                <circle cx="50" cy="50" r="8" fill="#FFFBF0" />
              </svg>
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "16px",
                backgroundColor: "rgba(230, 57, 70, 0.22)",
                color: "#FFF6E5",
                border: "2px solid rgba(255, 209, 102, 0.65)",
                borderRadius: "18px",
                padding: "12px 34px",
                fontSize: "34px",
                fontWeight: 800,
              }}
            >
              <span>Bính Ngọ 2026</span>
              <span style={{ color: "#FFD166" }}>→</span>
              <span>Đinh Mùi 2027</span>
            </div>

            <div
              style={{
                display: "flex",
                fontSize: "25px",
                fontWeight: 500,
                color: "#D8CCE8",
                marginTop: "4px",
              }}
            >
              Đêm Hội Hoa Đăng trên Hồ Gương • Bốn mùa ký ức & Pháo hoa Giao thừa 00:00
            </div>
          </div>

          {/* Bottom Mirror Lake Horizon & Season Strip */}
          <div
            style={{
              width: "100%",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              borderTop: "1.5px solid rgba(255, 209, 102, 0.28)",
              paddingTop: "20px",
              fontSize: "20px",
              fontWeight: 600,
              color: "#E8DCFA",
            }}
          >
            <div style={{ display: "flex", gap: "18px", alignItems: "center" }}>
              <span style={{ color: "#FF9EAA" }}>Xuân</span>
              <span style={{ color: "rgba(255,209,102,0.5)" }}>•</span>
              <span style={{ color: "#FFD166" }}>Hạ</span>
              <span style={{ color: "rgba(255,209,102,0.5)" }}>•</span>
              <span style={{ color: "#FF9F5A" }}>Thu</span>
              <span style={{ color: "rgba(255,209,102,0.5)" }}>•</span>
              <span style={{ color: "#7DD3FC" }}>Đông</span>
            </div>
            <div
              style={{
                display: "flex",
                color: "#FFD166",
                fontWeight: 800,
                letterSpacing: "1px",
              }}
            >
              06/02/2027 • 00:00 UTC+7
            </div>
          </div>
        </div>
      </div>
    ),
    {
      ...size,
    }
  );
}
