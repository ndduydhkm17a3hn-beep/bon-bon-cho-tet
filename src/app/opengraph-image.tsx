import { ImageResponse } from "next/og";

export const runtime = "edge";
export const alt = "Bon Bon Chở Tết — Recap Bính Ngọ 2026 → Đinh Mùi 2027";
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
          background: "linear-gradient(145deg, #FFFBF0 0%, #FFF4DA 55%, #FFE8B6 100%)",
          padding: "36px",
          position: "relative",
          fontFamily: "sans-serif",
          color: "#231F20",
        }}
      >
        {/* Festive outer red + gold double frame */}
        <div
          style={{
            width: "100%",
            height: "100%",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "space-between",
            borderRadius: "28px",
            border: "6px solid #E63946",
            backgroundColor: "#FFFBF0",
            padding: "42px 56px",
            boxShadow: "10px 10px 0px #231F20",
            position: "relative",
          }}
        >
          {/* Top festive pennant accent bar */}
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
                backgroundColor: "#FFB703",
                border: "3px solid #231F20",
                borderRadius: "999px",
                padding: "10px 24px",
                fontSize: "22px",
                fontWeight: 800,
                letterSpacing: "1px",
                color: "#231F20",
              }}
            >
              <span>CHỢ HOA NẮNG SỚM</span>
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "10px",
              }}
            >
              <div
                style={{
                  width: "18px",
                  height: "18px",
                  borderRadius: "999px",
                  backgroundColor: "#E63946",
                  border: "2px solid #231F20",
                  display: "flex",
                }}
              />
              <div
                style={{
                  width: "18px",
                  height: "18px",
                  borderRadius: "999px",
                  backgroundColor: "#FFB703",
                  border: "2px solid #231F20",
                  display: "flex",
                }}
              />
              <div
                style={{
                  width: "18px",
                  height: "18px",
                  borderRadius: "999px",
                  backgroundColor: "#1B998B",
                  border: "2px solid #231F20",
                  display: "flex",
                }}
              />
            </div>
          </div>

          {/* Center Hero Typography */}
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
                gap: "18px",
              }}
            >
              {/* Stylized Hoa Mai Blossom */}
              <svg
                width="64"
                height="64"
                viewBox="0 0 100 100"
                style={{ display: "flex" }}
              >
                <circle cx="50" cy="24" r="18" fill="#FFB703" stroke="#231F20" strokeWidth="4" />
                <circle cx="75" cy="42" r="18" fill="#FFB703" stroke="#231F20" strokeWidth="4" />
                <circle cx="65" cy="70" r="18" fill="#FFB703" stroke="#231F20" strokeWidth="4" />
                <circle cx="35" cy="70" r="18" fill="#FFB703" stroke="#231F20" strokeWidth="4" />
                <circle cx="25" cy="42" r="18" fill="#FFB703" stroke="#231F20" strokeWidth="4" />
                <circle cx="50" cy="50" r="13" fill="#E63946" stroke="#231F20" strokeWidth="4" />
              </svg>

              <div
                style={{
                  display: "flex",
                  fontSize: "82px",
                  fontWeight: 900,
                  lineHeight: 1.05,
                  color: "#E63946",
                  letterSpacing: "-1px",
                }}
              >
                Bon Bon Chở Tết
              </div>

              {/* Stylized Hoa Đào Blossom */}
              <svg
                width="64"
                height="64"
                viewBox="0 0 100 100"
                style={{ display: "flex" }}
              >
                <circle cx="50" cy="24" r="18" fill="#FF6B81" stroke="#231F20" strokeWidth="4" />
                <circle cx="75" cy="42" r="18" fill="#FF6B81" stroke="#231F20" strokeWidth="4" />
                <circle cx="65" cy="70" r="18" fill="#FF6B81" stroke="#231F20" strokeWidth="4" />
                <circle cx="35" cy="70" r="18" fill="#FF6B81" stroke="#231F20" strokeWidth="4" />
                <circle cx="25" cy="42" r="18" fill="#FF6B81" stroke="#231F20" strokeWidth="4" />
                <circle cx="50" cy="50" r="13" fill="#FFB703" stroke="#231F20" strokeWidth="4" />
              </svg>
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "16px",
                backgroundColor: "#E63946",
                color: "#FFFBF0",
                border: "4px solid #231F20",
                borderRadius: "20px",
                padding: "14px 36px",
                fontSize: "36px",
                fontWeight: 800,
                boxShadow: "6px 6px 0px #231F20",
              }}
            >
              <span>Bính Ngọ 2026</span>
              <span style={{ color: "#FFD166" }}>→</span>
              <span>Đinh Mùi 2027</span>
            </div>

            <div
              style={{
                display: "flex",
                fontSize: "26px",
                fontWeight: 600,
                color: "#5C534E",
                marginTop: "6px",
              }}
            >
              Hành trình 4 mùa rực rỡ • Đếm ngược pháo hoa Giao thừa 00:00
            </div>
          </div>

          {/* Bottom Season Strip */}
          <div
            style={{
              width: "100%",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              borderTop: "3px dashed #231F20",
              paddingTop: "20px",
              fontSize: "20px",
              fontWeight: 700,
              color: "#231F20",
            }}
          >
            <div style={{ display: "flex", gap: "18px" }}>
              <span style={{ color: "#E63946" }}>Xuân Mở Bát</span>
              <span>•</span>
              <span style={{ color: "#FF6B2B" }}>Hạ Cháy Phố</span>
              <span>•</span>
              <span style={{ color: "#1B998B" }}>Thu Đèn Lồng</span>
              <span>•</span>
              <span style={{ color: "#1D4E89" }}>Đông Chở Tết</span>
            </div>
            <div
              style={{
                display: "flex",
                color: "#E63946",
                fontWeight: 800,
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
