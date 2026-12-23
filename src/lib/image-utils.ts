import exifr from "exifr";
import imageCompression from "browser-image-compression";
import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
import timezone from "dayjs/plugin/timezone";
import { VN_TIMEZONE } from "@/lib/lunar-seasons";
import { createClient } from "@/lib/supabase/client";

dayjs.extend(utc);
dayjs.extend(timezone);

const MIN_VALID_UNIX_SEC = 1_577_836_800; // 2020-01-01T00:00:00Z
const MAX_VALID_UNIX_SEC = 1_830_297_599; // 2027-12-31T23:59:59Z

function formatToVnIso(dateInput: Date | number | string): string | null {
  const parsed = dayjs(dateInput);
  if (!parsed.isValid()) return null;
  return parsed.tz(VN_TIMEZONE).format("YYYY-MM-DDTHH:mm:ssZ");
}

/**
 * Parses common photo date patterns from filenames (e.g., IMG_20260715_183045.jpg,
 * PXL_20260218_091522.jpg, 2026-07-15.webp, or Unix timestamps 17xxxxxxxx / 17xxxxxxxxxxx
 * within 2020–2027) and formats as ISO-8601 in +07:00.
 */
export function extractDateFromFilename(fileName: string): string | null {
  const stem = fileName.replace(/\.[^.]+$/, "");

  // 1. YYYYMMDD or YYYY-MM-DD (optionally followed by HHmmss or HH-mm-ss)
  const ymdMatch = stem.match(
    /(?:^|[^\d])(202[0-7])[-_.]?(0[1-9]|1[0-2])[-_.]?(0[1-9]|[12]\d|3[01])(?:[T_\s.-]?([01]\d|2[0-3])[-_:.]?([0-5]\d)(?:[-_:.]?([0-5]\d))?)?(?:[^\d]|$)/
  );
  if (ymdMatch) {
    const [, yearStr, monthStr, dayStr, hourStr, minStr, secStr] = ymdMatch;
    const year = Number(yearStr);
    const month = Number(monthStr);
    const day = Number(dayStr);
    const hh = hourStr ?? "12";
    const mm = minStr ?? "00";
    const ss = secStr ?? "00";

    const candidate = dayjs.tz(
      `${yearStr}-${monthStr}-${dayStr}T${hh}:${mm}:${ss}`,
      VN_TIMEZONE
    );
    if (
      candidate.isValid() &&
      candidate.year() === year &&
      candidate.month() + 1 === month &&
      candidate.date() === day
    ) {
      return candidate.format("YYYY-MM-DDTHH:mm:ssZ");
    }
  }

  // 2. Unix timestamp in milliseconds (13 digits) or seconds (10 digits) inside 2020..2027
  const unixMatches = stem.matchAll(/(?:^|[^\d])(\d{13}|\d{10})(?=[^\d]|$)/g);
  for (const match of unixMatches) {
    const digits = match[1];
    const numeric = Number(digits);
    if (!Number.isFinite(numeric)) continue;

    const seconds = digits.length === 13 ? Math.floor(numeric / 1000) : numeric;
    if (seconds >= MIN_VALID_UNIX_SEC && seconds <= MAX_VALID_UNIX_SEC) {
      const ms = digits.length === 13 ? numeric : numeric * 1000;
      const formatted = formatToVnIso(ms);
      if (formatted) return formatted;
    }
  }

  return null;
}

/**
 * Extracts EXIF DateTimeOriginal/CreateDate from a photo file and formats as ISO-8601 in +07:00.
 * Falls back to parsing common filename date/timestamp patterns, then file.lastModified,
 * then current Vietnam time.
 */
export async function extractPhotoDateIso(file: File): Promise<string> {
  try {
    const exifData = (await exifr.parse(file, {
      pick: ["DateTimeOriginal", "CreateDate", "ModifyDate"],
    })) as
      | {
          DateTimeOriginal?: Date | string;
          CreateDate?: Date | string;
          ModifyDate?: Date | string;
        }
      | undefined;

    const rawDate =
      exifData?.DateTimeOriginal ??
      exifData?.CreateDate ??
      exifData?.ModifyDate;

    if (rawDate) {
      const formatted = formatToVnIso(rawDate);
      if (formatted) return formatted;
    }
  } catch {
    // Non-EXIF images (WebP, screenshots, PNG) gracefully fall back below
  }

  const fromName = extractDateFromFilename(file.name);
  if (fromName) {
    return fromName;
  }

  if (typeof file.lastModified === "number" && file.lastModified > 0) {
    const formatted = formatToVnIso(file.lastModified);
    if (formatted) return formatted;
  }

  return dayjs().tz(VN_TIMEZONE).format("YYYY-MM-DDTHH:mm:ssZ");
}

/**
 * Compresses an image File/Blob to WebP (<= 1080px longest edge, <= 0.25 MB).
 */
export async function compressToWebp(file: File | Blob): Promise<File> {
  const inputFile =
    file instanceof File
      ? file
      : new File([file], "moment.jpg", {
          type: file.type || "image/jpeg",
        });

  const compressedBlob = await imageCompression(inputFile, {
    maxWidthOrHeight: 1080,
    maxSizeMB: 0.25,
    fileType: "image/webp",
    useWebWorker: true,
    initialQuality: 0.82,
  });

  const baseName = inputFile.name.replace(/\.[^.]+$/, "") || "moment";
  return new File([compressedBlob], `${baseName}.webp`, {
    type: "image/webp",
  });
}

async function fetchImageBlobFromUrl(url: string): Promise<Blob> {
  // Data URLs or blob URLs created locally can be fetched directly in browser
  if (url.startsWith("blob:") || url.startsWith("data:") || url.startsWith("/")) {
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error("Không thể đọc ảnh tạm từ trình duyệt.");
    }
    return res.blob();
  }

  // Remote Locket/Firebase URLs go through our SSRF-allowlisted proxy to avoid CORS failures
  const proxyUrl = `/api/locket/proxy-image?url=${encodeURIComponent(url)}`;
  try {
    const proxyRes = await fetch(proxyUrl);
    if (proxyRes.ok) {
      return await proxyRes.blob();
    }
  } catch {
    // Attempt direct fetch fallback below
  }

  const directRes = await fetch(url);
  if (!directRes.ok) {
    throw new Error("Không thể tải ảnh từ Locket để lưu trữ.");
  }
  return directRes.blob();
}

/**
 * Compresses a local File or remote Locket URL to WebP and uploads it to Supabase Storage
 * under `recap-photos/${userId}/${uuid}.webp`, returning the public CDN URL.
 */
export async function uploadMomentPhotoToSupabase(
  source: File | string,
  userId: string
): Promise<string> {
  if (typeof source === "string") {
    // Already hosted in our Supabase Storage bucket or static demo assets
    if (
      source.includes("/storage/v1/object/public/recap-photos/") ||
      source.startsWith("/owner-photos/")
    ) {
      return source;
    }
  }

  const supabase = createClient();
  if (!supabase) {
    throw new Error(
      "Supabase chưa được cấu hình nên không thể tải ảnh lên đám mây."
    );
  }

  const rawBlob: File | Blob =
    typeof source === "string" ? await fetchImageBlobFromUrl(source) : source;

  const webpFile = await compressToWebp(rawBlob);
  const filePath = `${userId}/${crypto.randomUUID()}.webp`;

  const { error: uploadError } = await supabase.storage
    .from("recap-photos")
    .upload(filePath, webpFile, {
      contentType: "image/webp",
      cacheControl: "31536000",
      upsert: false,
    });

  if (uploadError) {
    throw new Error(
      `Không thể tải ảnh lên Supabase Storage: ${uploadError.message}`
    );
  }

  const { data: publicUrlData } = supabase.storage
    .from("recap-photos")
    .getPublicUrl(filePath);

  return publicUrlData.publicUrl;
}
