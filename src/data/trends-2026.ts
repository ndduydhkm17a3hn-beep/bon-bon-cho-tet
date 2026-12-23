import type { SeasonId } from "@/types/recap";

export interface StreetSignPair {
  trend: readonly string[];
  classic: readonly string[];
}

export const STREET_SIGNS: Record<SeasonId, StreetSignPair> = {
  xuan: {
    trend: [
      "Tằng tằng tắng tăng",
      "Ấn phát tài – Tay hứng lộc",
      "Chị Bờ Vai",
    ],
    classic: [
      "Phở gia truyền",
      "Chợ hoa sáng sớm",
      "Chúc mừng năm mới",
    ],
  },
  ha: {
    trend: [
      "Đi bão ASEAN Cup 2026 🏆",
      "Khá niche",
      "Ăm chã húi, bà chã hơm",
    ],
    classic: [
      "Cà phê phin ghế nhựa",
      "Trà chanh vỉa hè",
      "Nước mía siêu sạch",
    ],
  },
  thu: {
    trend: [
      "Đu concert",
      "Say the Word!",
      "Bông đẹp quá kìa!",
    ],
    classic: [
      "Cốm vòng Hà Nội",
      "Đèn lồng phố cổ",
      "Ăn cơm chưa?",
    ],
  },
  dong: {
    trend: [
      "Đang tích lũy tài sản",
      "Cơ địa khó thất nghiệp",
      "Quét QR & hỏi AI",
    ],
    classic: [
      "Chợ hoa 29 Tết",
      "Gói bánh chưng xanh",
      "Quét mã chuyển khoản",
    ],
  },
};

export const POLAROID_TREND_TAGS: readonly string[] = [
  "Peak thật sự",
  "Bá khí ngút trời",
  "Khá niche",
  "Cổ điển, tôn trọng",
  "Đi bão 2026 🏆",
  "Hỏi AI chưa?",
  "Lò vi sóng",
] as const;

export const MANIFEST_PRESETS: {
  trend: readonly string[];
  classic: readonly string[];
} = {
  trend: [
    "2027 tích lũy tài sản x10, ví luôn dày",
    "Cơ địa khó thất nghiệp, deadline tự né",
    "Sức khỏe peak thật sự, đi chơi không mệt",
    "Đu concert hàng đầu, đi đâu cũng trúng lộc",
    "Tình duyên mở bát rực rỡ, hết ế bền vững",
  ],
  classic: [
    "Gia đình bình an, sức khỏe dồi dào quanh năm",
    "Công việc hanh thông, vạn sự như ý",
    "Học hành tấn tới, gặt hái nhiều thành công",
    "Cả năm vui vẻ, đi đâu cũng gặp quý nhân",
    "Tiền vào như nước, nhà cửa ấm êm sung túc",
  ],
};
