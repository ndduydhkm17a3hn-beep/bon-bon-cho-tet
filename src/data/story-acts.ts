import type { SeasonId } from "@/types/recap";

export type JourneyArchetype = "lac-long" | "au-co";

export interface ArchetypeOption {
  id: JourneyArchetype;
  emoji: string;
  label: string;
  shortName: string;
  tagline: string;
  sealTitle: string;
  prophecy: string;
}

export const ARCHETYPE_OPTIONS: readonly ArchetypeOption[] = [
  {
    id: "lac-long",
    emoji: "🐉",
    label: "🐉 Hào Khí Lạc Long",
    shortName: "Hào Khí Lạc Long",
    tagline: "Bứt phá & Chinh phục",
    sealTitle: "Ấn Lạc Long • Bứt Phá 2027",
    prophecy:
      "Mang hào khí cưỡi sóng biển Đông từ Vịnh Hạ Long đến Đèo Hải Vân: năm Đinh Mùi 2027 bứt phá ngoạn mục, dám đi xa và chinh phục mọi đỉnh cao.",
  },
  {
    id: "au-co",
    emoji: "🕊️",
    label: "🕊️ Duyên Lành Âu Cơ",
    shortName: "Duyên Lành Âu Cơ",
    tagline: "Bình an & Sum vầy",
    sealTitle: "Ấn Âu Cơ • An Hòa 2027",
    prophecy:
      "Mang duyên lành cánh Hạc non cao từ Tây Bắc đến cao nguyên Đà Lạt: năm Đinh Mùi 2027 tâm an trí sáng, người thương kề bên và mỗi ngày đều ấm áp sum vầy.",
  },
] as const;

export function getArchetypeOption(id: JourneyArchetype): ArchetypeOption {
  return (
    ARCHETYPE_OPTIONS.find((item) => item.id === id) ?? ARCHETYPE_OPTIONS[0]
  );
}

export interface StoryBeatLines {
  line1: string;
  line2: string;
}

export interface StoryActConfig {
  id: SeasonId;
  actRoman: string; // e.g. "HỒI I"
  actHeading: string; // e.g. "Khai Xuân Bắc Bộ"
  fullTitle: string; // e.g. "Hồi I • Khai Xuân Bắc Bộ"
  epigraph: string;
  landmarksLine: string;
  rangeStart: number;
  rangeEnd: number;
  beats: Record<JourneyArchetype, readonly [StoryBeatLines, StoryBeatLines]>;
}

export const STORY_ACTS: Record<SeasonId, StoryActConfig> = {
  xuan: {
    id: "xuan",
    actRoman: "HỒI I",
    actHeading: "Khai Xuân Bắc Bộ",
    fullTitle: "Hồi I • Khai Xuân Bắc Bộ",
    epigraph:
      "Từ Đoan Môn Thăng Long, Hồ Gươm Tháp Rùa, Chùa Một Cột đến Vịnh Hạ Long nơi Rồng đáp xuống",
    landmarksLine:
      "Hoàng Thành Thăng Long • Hồ Gươm – Tháp Rùa • Chùa Một Cột • Vịnh Hạ Long",
    rangeStart: 0.0,
    rangeEnd: 0.28,
    beats: {
      "lac-long": [
        {
          line1:
            "Nắng sớm xuyên vòm son Đoan Môn, lướt qua mặt Hồ Gươm Tháp Rùa và dáng sen Chùa Một Cột,",
          line2:
            "tiếng máy nổ giòn tan đánh thức khát vọng mở đường năm Bính Ngọ.",
        },
        {
          line1:
            "Xa kia Vịnh Hạ Long hiện lên nơi Rồng thiêng đáp xuống giữa sóng biếc —",
          line2:
            "ta gói một lời hẹn đầu năm: nhất định đi xa hơn chính mình của hôm qua.",
        },
      ],
      "au-co": [
        {
          line1:
            "Sương mai còn vương trên Tháp Rùa, Chùa Một Cột và sắc đào phai Hoàng Thành Thăng Long,",
          line2:
            "một vòng xe thật chậm để lòng kịp nghe nhịp thở dịu êm ngày đầu xuân.",
        },
        {
          line1:
            "Từ hương trà sen phố cổ đến mặt nước thanh bình Vịnh Hạ Long,",
          line2:
            "hạt mầm bình an đã khẽ nảy chồi ngay từ những ngày mở bát đầu năm.",
        },
      ],
    },
  },
  ha: {
    id: "ha",
    actRoman: "HỒI II",
    actHeading: "50 Xuống Biển",
    fullTitle: "Hồi II • 50 Xuống Biển",
    epigraph:
      "Cưỡi sóng Lạc Long Quân qua Ngọ Môn Huế, Đèo Hải Vân, Cầu Rồng Đà Nẵng ra Biển Đông & Phú Quốc",
    landmarksLine:
      "Kinh Thành Huế – Sông Hương • Đèo Hải Vân • Cầu Rồng Đà Nẵng • Biển Đông & Phú Quốc",
    rangeStart: 0.28,
    rangeEnd: 0.48,
    beats: {
      "lac-long": [
        {
          line1:
            "Theo dấu Lạc Long Quân qua Ngọ Môn Sông Hương, vặn ga vượt Đèo Hải Vân lộng gió,",
          line2:
            "ánh lửa Cầu Rồng Đà Nẵng rực sáng tiếp thêm bản lĩnh cho những ngày rực lửa nhất.",
        },
        {
          line1:
            "Mở rộng tầm mắt trước Biển Đông xanh thẳm và hoàng hôn Phú Quốc bao la —",
          line2:
            "sóng đời có cao đến mấy cũng chỉ khiến tay lái năm 2026 thêm vững vàng.",
        },
      ],
      "au-co": [
        {
          line1:
            "Sông Hương lững lờ bên Ngọ Môn, mây vắt ngang Đèo Hải Vân và ánh đèn Cầu Rồng soi bóng nước,",
          line2:
            "mùa hè miền Trung dạy ta mỉm cười trước nắng gió trên mọi cung đường xa.",
        },
        {
          line1:
            "Từ ly cà phê vỉa hè đến tiếng sóng rì rào ngoài khơi Biển Đông và Phú Quốc —",
          line2:
            "hóa ra điều rực rỡ nhất mùa hạ là có những người thương cùng đi chung một chuyến xe.",
        },
      ],
    },
  },
  thu: {
    id: "thu",
    actRoman: "HỒI III",
    actHeading: "50 Lên Non",
    fullTitle: "Hồi III • 50 Lên Non",
    epigraph:
      "Cánh Hạc qua Tràng An Ninh Bình, ruộng bậc thang Tây Bắc, Hội An, Đà Lạt đến Bến Thành Sài Gòn",
    landmarksLine:
      "Tràng An Ninh Bình • Tây Bắc / Sa Pa • Phố Cổ Hội An • Đà Lạt • Sài Gòn",
    rangeStart: 0.48,
    rangeEnd: 0.68,
    beats: {
      "lac-long": [
        {
          line1:
            "Cánh Hạc vút qua non nước Tràng An Ninh Bình, ruộng bậc thang Tây Bắc Sa Pa vàng óng,",
          line2:
            "lướt qua đèn lồng Hội An, rừng thông Đà Lạt đến nhịp sống sôi động Bến Thành Sài Gòn.",
        },
        {
          line1:
            "Đi trọn non cao ba miền giữa tiết thu trong trẻo,",
          line2:
            "người chinh phục chợt nhận ra đâu là ngọn lửa thật sự đáng giữ lại trong tim.",
        },
      ],
      "au-co": [
        {
          line1:
            "Từ mái chèo êm ả Tràng An, biển mây Sa Pa đến phố cổ Hội An và sương sớm cao nguyên Đà Lạt,",
          line2:
            "cánh Hạc Âu Cơ ghé cả gió sông Bến Bạch Đằng Sài Gòn vỗ về nửa năm vội vã.",
        },
        {
          line1:
            "Đi qua bao nhiêu cảnh đẹp khắp non sông ba miền,",
          line2:
            "tim mình dịu lại — biết ơn từng bàn tay đã âm thầm giữ đèn ấm phía sau lưng.",
        },
      ],
    },
  },
  dong: {
    id: "dong",
    actRoman: "HỒI IV",
    actHeading: "Quy Hội Sân Vận Động Trống Đồng",
    fullTitle: "Hồi IV • Quy Hội Sân Vận Động Trống Đồng",
    epigraph:
      "Từ Đền Hùng Phong Châu và chợ hoa 29 Tết ba miền, Rồng Tiên Bắc–Trung–Nam hội tụ đón Giao thừa Đinh Mùi 2027",
    landmarksLine:
      "Đền Hùng Phong Châu • Chợ hoa Nhật Tân & Bến Bình Đông • Sân Vận Động Trống Đồng",
    rangeStart: 0.68,
    rangeEnd: 0.87,
    beats: {
      "lac-long": [
        {
          line1:
            "Hướng về Đền Hùng đất Tổ Phong Châu, gom sắc đào Nhật Tân Hà Nội và thuyền mai Bến Bình Đông Sài Gòn,",
          line2:
            "trăm nẻo đường xuôi biển lên non cùng quy hội về Sân Vận Động Trống Đồng rực sáng!",
        },
        {
          line1:
            "Rồng Tiên Bắc–Trung–Nam chạm mặt nhau giữa tiếng trống đồng vang vọng trời đêm —",
          line2:
            "mọi hành trình bứt phá đẹp nhất khi cuối đường là khoảnh khắc Giao thừa sum vầy.",
        },
      ],
      "au-co": [
        {
          line1:
            "Từ hương trầm Đền Hùng Phú Thọ đến nhộn nhịp chợ hoa 29 Tết từ Nhật Tân tới Bến Bình Đông,",
          line2:
            "Rồng Lạc và Tiên Hạc dẫn ta tiến vào Sân Vận Động Trống Đồng lung linh ánh vàng.",
        },
        {
          line1:
            "Cả Bắc–Trung–Nam cùng chung một nhịp đếm ngược đón Xuân Đinh Mùi 2027 —",
          line2:
            "mọi con đường xa suốt một năm hóa ra đều dịu dàng đưa ta trở về nhà.",
        },
      ],
    },
  },
};
