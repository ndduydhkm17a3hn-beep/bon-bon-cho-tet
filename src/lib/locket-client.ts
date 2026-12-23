import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
import timezone from "dayjs/plugin/timezone";
import { VN_TIMEZONE } from "@/lib/lunar-seasons";

dayjs.extend(utc);
dayjs.extend(timezone);

export interface LocketMomentItem {
  id: string;
  imageUrl: string;
  caption: string;
  takenAt: string;
  sender?: string;
}

export type LocketFetchScope = "all" | "2026";

export interface FetchLocketOptions {
  scope?: LocketFetchScope;
}

export type LocketErrorCode =
  | "CONFIG_MISSING"
  | "INVALID_TOKEN"
  | "INVALID_CREDENTIALS"
  | "NETWORK_ERROR"
  | "SCHEMA_CHANGED";

export class LocketClientError extends Error {
  readonly code: LocketErrorCode;
  readonly statusCode: number;

  constructor(code: LocketErrorCode, message: string, statusCode = 502) {
    super(message);
    this.name = "LocketClientError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

const BINH_NGO_START_MS = dayjs
  .tz("2026-02-17T00:00:00+07:00", VN_TIMEZONE)
  .valueOf();
const BINH_NGO_END_MS = dayjs
  .tz("2027-02-05T23:59:59+07:00", VN_TIMEZONE)
  .valueOf();

const MAX_MOMENTS = 5000;
const MAX_PAGES = 250;
const REQUEST_TIMEOUT_MS = 15_000;

const LOCKET_MOMENTS_ENDPOINT =
  "https://api.locketcamera.com/getLatestMomentV2";

const ALLOWED_IMAGE_HOST_SUFFIXES = [
  "firebasestorage.googleapis.com",
  "storage.googleapis.com",
  "firebasestorage.app",
  "locketcamera.com",
  "googleusercontent.com",
] as const;

export function isAllowedLocketImageUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:") return false;
    if (parsed.username || parsed.password) return false;
    const host = parsed.hostname.toLowerCase();
    return ALLOWED_IMAGE_HOST_SUFFIXES.some(
      (allowed) => host === allowed || host.endsWith(`.${allowed}`)
    );
  } catch {
    return false;
  }
}

function parseTimestampMs(rawDate: unknown): number | null {
  if (typeof rawDate === "number" && Number.isFinite(rawDate)) {
    return rawDate > 1e12 ? rawDate : rawDate * 1000;
  }
  if (typeof rawDate === "string" && rawDate.trim().length > 0) {
    const numeric = Number(rawDate);
    if (Number.isFinite(numeric)) {
      return numeric > 1e12 ? numeric : numeric * 1000;
    }
    const parsed = dayjs(rawDate).valueOf();
    return Number.isNaN(parsed) ? null : parsed;
  }
  if (rawDate && typeof rawDate === "object") {
    const obj = rawDate as Record<string, unknown>;
    const seconds =
      typeof obj._seconds === "number"
        ? obj._seconds
        : typeof obj.seconds === "number"
          ? obj.seconds
          : null;
    if (seconds !== null && Number.isFinite(seconds)) {
      return seconds * 1000;
    }
  }
  return null;
}

function extractCaption(raw: Record<string, unknown>): string {
  if (typeof raw.caption === "string" && raw.caption.trim()) {
    return raw.caption.trim().slice(0, 240);
  }

  if (Array.isArray(raw.overlays)) {
    for (const overlay of raw.overlays) {
      if (!overlay || typeof overlay !== "object") continue;
      const o = overlay as Record<string, unknown>;
      if (typeof o.alt_text === "string" && o.alt_text.trim()) {
        return o.alt_text.trim().slice(0, 240);
      }
      if (o.data && typeof o.data === "object") {
        const data = o.data as Record<string, unknown>;
        if (typeof data.text === "string" && data.text.trim()) {
          return data.text.trim().slice(0, 240);
        }
      }
    }
  }

  return "";
}

function extractImageUrl(raw: Record<string, unknown>): string | null {
  const candidates = [
    raw.thumbnail_url,
    raw.image_url,
    raw.media_url,
    raw.photo_url,
  ];
  for (const candidate of candidates) {
    if (typeof candidate === "string" && candidate.startsWith("https://")) {
      return candidate;
    }
  }
  return null;
}

function extractRawMomentsAndNextToken(payload: unknown): {
  items: Record<string, unknown>[];
  nextPageToken: string | null;
} | null {
  if (!payload || typeof payload !== "object") return null;
  const root = payload as Record<string, unknown>;
  const result =
    root.result && typeof root.result === "object"
      ? (root.result as Record<string, unknown>)
      : root;

  let rawList: unknown = null;
  let nextPageToken: string | null = null;

  if (Array.isArray(result.data)) {
    rawList = result.data;
    if (typeof result.next_page_token === "string") {
      nextPageToken = result.next_page_token;
    }
  } else if (result.data && typeof result.data === "object") {
    const inner = result.data as Record<string, unknown>;
    if (Array.isArray(inner.moments)) {
      rawList = inner.moments;
    } else if (Array.isArray(inner.data)) {
      rawList = inner.data;
    }
    if (typeof inner.next_page_token === "string") {
      nextPageToken = inner.next_page_token;
    }
  } else if (Array.isArray(result.moments)) {
    rawList = result.moments;
    if (typeof result.next_page_token === "string") {
      nextPageToken = result.next_page_token;
    }
  }

  if (!Array.isArray(rawList)) return null;

  const items = rawList.filter(
    (entry): entry is Record<string, unknown> =>
      Boolean(entry) && typeof entry === "object"
  );

  return { items, nextPageToken };
}

async function fetchMomentsWithBearerToken(
  rawToken: string,
  scope: LocketFetchScope,
  authKind: "token" | "credentials"
): Promise<LocketMomentItem[]> {
  const bearerToken = rawToken.trim().replace(/^bearer\s+/i, "").trim();
  if (bearerToken.length < 20) {
    throw new LocketClientError(
      "INVALID_TOKEN",
      "Token Locket không hợp lệ hoặc quá ngắn. Vui lòng dán lại đúng chuỗi idToken nhé!",
      401
    );
  }

  const collected: LocketMomentItem[] = [];
  const seenIds = new Set<string>();
  const seenPageTokens = new Set<string>();
  let pageToken: string | null = null;

  for (let page = 0; page < MAX_PAGES && collected.length < MAX_MOMENTS; page++) {
    if (pageToken) {
      if (seenPageTokens.has(pageToken)) {
        break;
      }
      seenPageTokens.add(pageToken);
    }

    let momentsRes: Response;
    try {
      const requestData: Record<string, unknown> = {
        excluded_users: [],
        fetch_streak: false,
        last_fetch: 1,
        should_count_missed_moments: false,
      };
      if (pageToken) {
        requestData.page_token = pageToken;
      }

      momentsRes = await fetch(LOCKET_MOMENTS_ENDPOINT, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${bearerToken}`,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({ data: requestData }),
        cache: "no-store",
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch {
      if (collected.length > 0) break;
      throw new LocketClientError(
        "NETWORK_ERROR",
        "Kết nối tới Locket bị gián đoạn. Vui lòng thử lại hoặc tải ảnh từ máy.",
        502
      );
    }

    if (momentsRes.status === 401 || momentsRes.status === 403) {
      if (authKind === "token") {
        throw new LocketClientError(
          "INVALID_TOKEN",
          "Token Locket đã hết hạn hoặc không hợp lệ. Vui lòng lấy token mới nhất hoặc chuyển sang Tải ảnh từ máy!",
          401
        );
      }
      throw new LocketClientError(
        "INVALID_CREDENTIALS",
        "Phiên Locket bị từ chối truy cập. Vui lòng kiểm tra tài khoản hoặc tải ảnh từ máy.",
        401
      );
    }

    if (!momentsRes.ok) {
      if (collected.length > 0) break;
      throw new LocketClientError(
        "SCHEMA_CHANGED",
        "API không chính thức của Locket đã thay đổi hoặc tạm gián đoạn. Hãy dùng tab Tải ảnh từ máy!",
        502
      );
    }

    let momentsBody: unknown;
    try {
      momentsBody = await momentsRes.json();
    } catch {
      if (collected.length > 0) break;
      throw new LocketClientError(
        "SCHEMA_CHANGED",
        "Dữ liệu ảnh trả về từ Locket không đúng cấu trúc mong đợi.",
        502
      );
    }

    const extracted = extractRawMomentsAndNextToken(momentsBody);
    if (!extracted) {
      if (collected.length > 0) break;
      throw new LocketClientError(
        "SCHEMA_CHANGED",
        "Định dạng danh sách ảnh từ Locket đã thay đổi. Vui lòng sử dụng tab Tải ảnh từ máy!",
        502
      );
    }

    let reachedBeforeYear = false;

    for (const raw of extracted.items) {
      if (collected.length >= MAX_MOMENTS) break;

      const imageUrl = extractImageUrl(raw);
      if (!imageUrl || !isAllowedLocketImageUrl(imageUrl)) continue;

      const tsMs = parseTimestampMs(raw.date ?? raw.created_at ?? raw.taken_at);
      if (tsMs === null) continue;

      if (scope === "2026") {
        if (tsMs < BINH_NGO_START_MS) {
          reachedBeforeYear = true;
          continue;
        }
        if (tsMs > BINH_NGO_END_MS) {
          continue;
        }
      }

      const rawId =
        typeof raw.canonical_uid === "string" && raw.canonical_uid
          ? raw.canonical_uid
          : typeof raw.uid === "string" && raw.uid
            ? raw.uid
            : typeof raw.id === "string" && raw.id
              ? raw.id
              : `locket-${tsMs}-${collected.length}`;

      if (seenIds.has(rawId)) continue;
      seenIds.add(rawId);

      const takenAt = dayjs(tsMs)
        .tz(VN_TIMEZONE)
        .format("YYYY-MM-DDTHH:mm:ssZ");

      const senderCandidate =
        typeof raw.sender === "string" && raw.sender.trim()
          ? raw.sender.trim().slice(0, 60)
          : typeof raw.user_name === "string" && raw.user_name.trim()
            ? raw.user_name.trim().slice(0, 60)
            : undefined;

      collected.push({
        id: rawId,
        imageUrl,
        caption: extractCaption(raw),
        takenAt,
        ...(senderCandidate ? { sender: senderCandidate } : {}),
      });
    }

    if (
      reachedBeforeYear ||
      !extracted.nextPageToken ||
      extracted.items.length === 0
    ) {
      break;
    }

    pageToken = extracted.nextPageToken;
  }

  return collected;
}

/**
 * Fetches Locket moments directly using a Locket Firebase ID token.
 * Works for BOTH Phone-number and Email Locket accounts without requiring LOCKET_FIREBASE_API_KEY.
 * Token stays strictly in RAM for this call and is NEVER logged or persisted.
 */
export async function fetchLocketMomentsByToken(
  idToken: string,
  options: FetchLocketOptions = {}
): Promise<LocketMomentItem[]> {
  const scope: LocketFetchScope = options.scope ?? "all";
  return fetchMomentsWithBearerToken(idToken, scope, "token");
}

/**
 * Fetches Locket moments via Email/Password Firebase sign-in (requires LOCKET_FIREBASE_API_KEY).
 * Credentials and Firebase ID tokens stay strictly in RAM for this call and are NEVER logged or persisted.
 */
export async function fetchLocketMoments(
  email: string,
  password: string,
  options: FetchLocketOptions = {}
): Promise<LocketMomentItem[]> {
  const scope: LocketFetchScope = options.scope ?? "all";
  const apiKey = process.env.LOCKET_FIREBASE_API_KEY?.trim();

  if (!apiKey) {
    throw new LocketClientError(
      "CONFIG_MISSING",
      "Máy chủ chưa cấu hình LOCKET_FIREBASE_API_KEY trong .env.local cho đăng nhập Email/Mật khẩu. Bạn có thể chuyển sang chế độ 'Dán Token Locket' (hỗ trợ cả SĐT) hoặc 'Tải ảnh từ máy'!",
      422
    );
  }

  const endpoint = `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(
    apiKey
  )}`;

  let authRes: Response;
  try {
    authRes = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email,
        password,
        returnSecureToken: true,
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch {
    throw new LocketClientError(
      "NETWORK_ERROR",
      "Không thể kết nối máy chủ xác thực Locket. Bạn có thể chuyển sang Dán Token hoặc Tải ảnh từ máy nhé!",
      502
    );
  }

  let authBody: Record<string, unknown> | null = null;
  try {
    authBody = (await authRes.json()) as Record<string, unknown>;
  } catch {
    throw new LocketClientError(
      "SCHEMA_CHANGED",
      "Phản hồi xác thực từ Locket không đúng định dạng dự kiến.",
      502
    );
  }

  if (!authRes.ok) {
    const errObj =
      authBody?.error && typeof authBody.error === "object"
        ? (authBody.error as Record<string, unknown>)
        : null;
    const fbMessage =
      typeof errObj?.message === "string" ? errObj.message.toUpperCase() : "";

    if (
      fbMessage.includes("INVALID_LOGIN_CREDENTIALS") ||
      fbMessage.includes("INVALID_PASSWORD") ||
      fbMessage.includes("EMAIL_NOT_FOUND") ||
      fbMessage.includes("INVALID_EMAIL") ||
      fbMessage.includes("USER_DISABLED") ||
      fbMessage.includes("TOO_MANY_ATTEMPTS")
    ) {
      throw new LocketClientError(
        "INVALID_CREDENTIALS",
        "Email hoặc mật khẩu Locket chưa đúng (hoặc tài khoản chỉ dùng SĐT). Hãy kiểm tra lại hoặc dùng chế độ Dán Token Locket!",
        401
      );
    }

    if (fbMessage.includes("API_KEY_INVALID")) {
      throw new LocketClientError(
        "CONFIG_MISSING",
        "Khóa LOCKET_FIREBASE_API_KEY trong .env.local không hợp lệ. Bạn hãy cập nhật khóa đúng hoặc chuyển sang chế độ 'Dán Token Locket'!",
        422
      );
    }

    throw new LocketClientError(
      "NETWORK_ERROR",
      "Không thể đăng nhập Locket vào lúc này. Bạn hãy thử chế độ Dán Token Locket hoặc tải ảnh từ máy nhé!",
      502
    );
  }

  const idToken =
    typeof authBody?.idToken === "string" ? authBody.idToken : null;
  if (!idToken) {
    throw new LocketClientError(
      "SCHEMA_CHANGED",
      "Locket không trả về phiên truy cập hợp lệ. Vui lòng chuyển sang tải ảnh từ máy.",
      502
    );
  }

  return fetchMomentsWithBearerToken(idToken, scope, "credentials");
}
