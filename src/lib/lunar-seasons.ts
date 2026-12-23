import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
import timezone from "dayjs/plugin/timezone";
import type { Chapter, Moment, RecapData, SeasonId } from "@/types/recap";

dayjs.extend(utc);
dayjs.extend(timezone);

export const VN_TIMEZONE = "Asia/Ho_Chi_Minh";

/**
 * Tháng Chạp năm Bính Ngọ 2026 là tháng thiếu (29 ngày).
 * Mùng 1 Tết Đinh Mùi 2027 bắt đầu chính xác vào 00:00:00 Thứ Bảy 06/02/2027 (UTC+7).
 */
export const NYE_TARGET_ISO = "2027-02-06T00:00:00+07:00";
export const NYE_TARGET_UTC_ISO = "2027-02-05T17:00:00Z";
export const NYE_TARGET_MS = dayjs.tz(NYE_TARGET_ISO, VN_TIMEZONE).valueOf();

export interface SeasonConfig {
  id: SeasonId;
  roman: string;
  title: string;
  defaultSubtitle: string;
  startIso: string;
  endIso: string;
  bgTintVar: string;
  heritageName: string;
  collectibleId: string;
  particleType: "hoa-dao" | "hoa-mai" | "la-thu";
}

export const SEASON_CONFIG: readonly SeasonConfig[] = [
  {
    id: "xuan",
    roman: "Chặng I",
    title: "Chặng I: Mở bát rực rỡ",
    defaultSubtitle: "Nắng sớm đầu xuân, khai xe mở hội khắp phố phường",
    startIso: "2026-02-17T00:00:00+07:00",
    endIso: "2026-05-16T23:59:59+07:00",
    bgTintVar: "var(--season-xuan-bg)",
    heritageName: "Hoàng Thành Thăng Long & mái đình làng",
    collectibleId: "banh-chung-tra-sen",
    particleType: "hoa-dao",
  },
  {
    id: "ha",
    roman: "Chặng II",
    title: "Chặng II: Hết ga cháy phố",
    defaultSubtitle: "Mùa hè rực nắng, cà phê ghế nhựa và những chuyến đi nhớ đời",
    startIso: "2026-05-17T00:00:00+07:00",
    endIso: "2026-08-12T23:59:59+07:00",
    bgTintVar: "var(--season-ha-bg)",
    heritageName: "Kinh thành Huế & mái nhà rường",
    collectibleId: "ca-phe-non-la",
    particleType: "hoa-mai",
  },
  {
    id: "thu",
    roman: "Chặng III",
    title: "Chặng III: Lượn phố chill hết nấc",
    defaultSubtitle: "Gió thu dịu nhẹ, đèn lồng rực sáng và những tối lượn phố",
    startIso: "2026-08-13T00:00:00+07:00",
    endIso: "2026-11-08T23:59:59+07:00",
    bgTintVar: "var(--season-thu-bg)",
    heritageName: "Phố Cổ Hội An & dãy đèn lồng",
    collectibleId: "den-long-banh-com",
    particleType: "la-thu",
  },
  {
    id: "dong",
    roman: "Chặng IV",
    title: "Chặng IV: Chở Tết về nhà",
    defaultSubtitle: "Chợ hoa 29 Tết rộn ràng, gom trọn yêu thương đón Giao thừa",
    startIso: "2026-11-09T00:00:00+07:00",
    endIso: "2027-02-05T23:59:59+07:00",
    bgTintVar: "var(--season-dong-bg)",
    heritageName: "Chợ hoa 29 Tết & mái nhà đón Giao thừa",
    collectibleId: "gom-bat-trang-pho",
    particleType: "hoa-dao",
  },
] as const;

export function getSeasonConfig(seasonId: SeasonId): SeasonConfig {
  const found = SEASON_CONFIG.find((s) => s.id === seasonId);
  return found ?? SEASON_CONFIG[0];
}

/**
 * Xác định mùa Âm lịch năm Bính Ngọ 2026 theo múi giờ Asia/Ho_Chi_Minh.
 * Nếu ảnh nằm ngoài khoảng Bính Ngọ 2026 (17/02/2026 – 05/02/2027), ví dụ khi lấy
 * toàn bộ lịch sử Locket nhiều năm, tự động phân bổ theo tháng dương lịch:
 * Tháng 2–4 -> "xuan", 5–7 -> "ha", 8–10 -> "thu", 11–1 -> "dong".
 */
export function getSeasonByDate(isoDate: string): SeasonId {
  const d = dayjs(isoDate).tz(VN_TIMEZONE);
  const ts = d.valueOf();
  if (Number.isNaN(ts)) return "xuan";

  for (const season of SEASON_CONFIG) {
    const start = dayjs.tz(season.startIso, VN_TIMEZONE).valueOf();
    const end = dayjs.tz(season.endIso, VN_TIMEZONE).valueOf();
    if (ts >= start && ts <= end) {
      return season.id;
    }
  }

  const month = d.month() + 1; // 1..12
  if (month >= 2 && month <= 4) return "xuan";
  if (month >= 5 && month <= 7) return "ha";
  if (month >= 8 && month <= 10) return "thu";
  return "dong";
}

export function groupMomentsIntoChapters(
  moments: Moment[],
  existingChapters?: Chapter[]
): Chapter[] {
  const sorted = [...moments].sort(
    (a, b) =>
      dayjs(a.takenAt).tz(VN_TIMEZONE).valueOf() -
      dayjs(b.takenAt).tz(VN_TIMEZONE).valueOf()
  );

  const buckets: Record<SeasonId, Moment[]> = {
    xuan: [],
    ha: [],
    thu: [],
    dong: [],
  };

  for (const moment of sorted) {
    const season = getSeasonByDate(moment.takenAt);
    buckets[season].push(moment);
  }

  return SEASON_CONFIG.map((cfg) => {
    const prev = existingChapters?.find((c) => c.id === cfg.id);
    return {
      id: cfg.id,
      title: prev?.title || cfg.title,
      subtitle: prev?.subtitle || cfg.defaultSubtitle,
      moments: buckets[cfg.id],
    };
  });
}

function deterministicHash(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export interface RecapStats {
  totalMoments: number;
  activeChaptersCount: number;
  busiestMonth: string | null; // "YYYY-MM"
  busiestMonthLabel: string | null; // "Tháng 10/2026"
  busiestMonthCount: number;
  latestMomentId: string | null;
  hiddenEggMomentId: string | null;
}

export function computeRecapStats(data: RecapData): RecapStats {
  const allMoments = data.chapters.flatMap((c) => c.moments);
  const activeChaptersCount = data.chapters.filter(
    (c) => c.moments.length > 0
  ).length;

  if (allMoments.length === 0) {
    return {
      totalMoments: 0,
      activeChaptersCount: 0,
      busiestMonth: null,
      busiestMonthLabel: null,
      busiestMonthCount: 0,
      latestMomentId: null,
      hiddenEggMomentId: null,
    };
  }

  const monthCounts = new Map<string, number>();
  let latestMoment = allMoments[0];
  let latestTs = dayjs(latestMoment.takenAt).tz(VN_TIMEZONE).valueOf();

  for (const m of allMoments) {
    const d = dayjs(m.takenAt).tz(VN_TIMEZONE);
    const key = d.format("YYYY-MM");
    monthCounts.set(key, (monthCounts.get(key) ?? 0) + 1);

    const ts = d.valueOf();
    if (ts > latestTs) {
      latestTs = ts;
      latestMoment = m;
    }
  }

  let busiestMonth: string | null = null;
  let busiestMonthCount = 0;
  for (const [key, count] of monthCounts.entries()) {
    if (count > busiestMonthCount) {
      busiestMonthCount = count;
      busiestMonth = key;
    }
  }

  const busiestMonthLabel = busiestMonth
    ? `Tháng ${Number(busiestMonth.split("-")[1])}/${busiestMonth.split("-")[0]}`
    : null;

  // Chọn 1 thẻ ẩn cố định (deterministic) để tránh Hydration mismatch
  const idSeed = allMoments.map((m) => m.id).join("|");
  const eggIndex = deterministicHash(idSeed) % allMoments.length;
  const hiddenEggMomentId = allMoments[eggIndex]?.id ?? null;

  return {
    totalMoments: allMoments.length,
    activeChaptersCount,
    busiestMonth,
    busiestMonthLabel,
    busiestMonthCount,
    latestMomentId: latestMoment.id,
    hiddenEggMomentId,
  };
}

export interface TimeRemaining {
  totalMs: number;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  isAfterNYE: boolean;
}

export function getTimeRemainingToNYE(nowMs: number = Date.now()): TimeRemaining {
  const diff = NYE_TARGET_MS - nowMs;
  if (diff <= 0) {
    return {
      totalMs: 0,
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      isAfterNYE: true,
    };
  }

  const totalSeconds = Math.floor(diff / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  return {
    totalMs: diff,
    days,
    hours,
    minutes,
    seconds,
    isAfterNYE: false,
  };
}

export function formatVietnameseDate(isoDate: string): string {
  const d = dayjs(isoDate).tz(VN_TIMEZONE);
  if (!d.isValid()) return "";
  return d.format("DD/MM/YYYY • HH:mm");
}
