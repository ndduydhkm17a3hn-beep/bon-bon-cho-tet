import type { SeasonId } from "@/types/recap";

export type CollectibleId =
  | "banh-chung-tra-sen"
  | "ca-phe-non-la"
  | "den-long-banh-com"
  | "gom-bat-trang-pho"
  | "quat-giay-to-he";

export interface CulturalCollectible {
  id: CollectibleId;
  name: string;
  category: string;
  seasonId: SeasonId | "hidden";
  emoji: string;
  accentColor: string;
  shortFact: string;
  proverb: string;
}

export const ROAD_COLLECTIBLES: readonly CulturalCollectible[] = [
  {
    id: "banh-chung-tra-sen",
    name: "Bánh chưng & Trà sen",
    category: "Ẩm thực & Đồ uống",
    seasonId: "xuan",
    emoji: "🫔",
    accentColor: "#1B998B",
    shortFact:
      "Bánh chưng xanh lá dong vuông vắn gói trọn hương đồng nội, nhâm nhi cùng ấm trà ướp sen Tây Hồ thơm ngát đầu xuân.",
    proverb: "Thịt mỡ, dưa hành, câu đối đỏ — Cây nêu, tràng pháo, bánh chưng xanh.",
  },
  {
    id: "ca-phe-non-la",
    name: "Cà phê phin & Nón lá",
    category: "Đồ uống & Đan lát",
    seasonId: "ha",
    emoji: "☕",
    accentColor: "#FF6B2B",
    shortFact:
      "Sáng hè ngồi ghế nhựa vỉa hè đợi từng giọt phin nhỏ chậm, đội chiếc nón lá bài thơ che nắng rực rỡ khắp nẻo đường.",
    proverb: "Sáng làm ly phin đậm đà, nắng hè có gắt cũng hóa mượt mà.",
  },
  {
    id: "den-long-banh-com",
    name: "Đèn lồng & Bánh cốm",
    category: "Vật dụng dân gian & Bánh",
    seasonId: "thu",
    emoji: "🏮",
    accentColor: "#FFB703",
    shortFact:
      "Đèn lồng lụa Hội An thắp sáng chiều thu dịu ngọt, thêm hộp bánh cốm dẻo thơm hương lúa non phố Hàng Than.",
    proverb: "Gió thu đưa nhẹ hương cốm mới, đèn lồng thắp sáng nẻo bình yên.",
  },
  {
    id: "gom-bat-trang-pho",
    name: "Bình Gốm Bát Tràng & Phở nóng",
    category: "Gốm sứ & Ẩm thực",
    seasonId: "dong",
    emoji: "🏺",
    accentColor: "#1D4E89",
    shortFact:
      "Chiều 29 Tết se lạnh xì xụp bát phở bò nghi ngút khói, mang bình gốm men lam Bát Tràng về cắm cành đào phai đón Giao thừa.",
    proverb: "Ước gì anh lấy được nàng, để anh mua gạch Bát Tràng về xây.",
  },
] as const;

export const HIDDEN_COLLECTIBLE: CulturalCollectible = {
  id: "quat-giay-to-he",
  name: "Quạt giấy & Tò he",
  category: "Đồ chơi & Thủ công dân gian",
  seasonId: "hidden",
  emoji: "🪭",
  accentColor: "#E63946",
  shortFact:
    "Bạn vừa tìm ra báu vật ẩn sau tấm ảnh! Chiếc quạt giấy Chàng Sơn và chú tò he nặn tay mở khóa Quẻ Đinh Mùi Thượng Cát đặc biệt ở Màn 6.",
  proverb: "Càng chịu khó lật mở ký ức, càng gặp nhiều duyên lành đầu năm.",
};

export const ALL_COLLECTIBLES: readonly CulturalCollectible[] = [
  ...ROAD_COLLECTIBLES,
  HIDDEN_COLLECTIBLE,
];

export function getCollectibleBySeason(
  seasonId: SeasonId
): CulturalCollectible {
  return (
    ROAD_COLLECTIBLES.find((item) => item.seasonId === seasonId) ??
    ROAD_COLLECTIBLES[0]
  );
}

export function getCollectibleById(
  id: CollectibleId
): CulturalCollectible | undefined {
  return ALL_COLLECTIBLES.find((item) => item.id === id);
}
