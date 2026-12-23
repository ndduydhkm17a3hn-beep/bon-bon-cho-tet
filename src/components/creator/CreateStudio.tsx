"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
import timezone from "dayjs/plugin/timezone";
import { del, get, set } from "idb-keyval";
import {
  AlertTriangle,
  ArrowLeft,
  Bike,
  Camera,
  Car,
  Check,
  CheckCircle2,
  Copy,
  Edit3,
  ExternalLink,
  Eye,
  Flame,
  KeyRound,
  Link2,
  Loader2,
  Lock,
  LogOut,
  Plus,
  RotateCcw,
  Send,
  Share2,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import ownerSampleRecap from "@/data/owner-recap.json";
import {
  getSeasonByDate,
  SEASON_CONFIG,
  VN_TIMEZONE,
} from "@/lib/lunar-seasons";
import { uploadMomentPhotoToSupabase } from "@/lib/image-utils";
import { createClient } from "@/lib/supabase/client";
import {
  RecapDataSchema,
  type CalligraphyWord,
  type CardFrame,
  type Chapter,
  type Moment,
  type OutfitType,
  type RecapData,
  type SeasonId,
  type VehicleType,
} from "@/types/recap";
import { RecapExperience } from "@/components/recap/RecapExperience";
import { LocketSyncTab } from "@/components/creator/LocketSyncTab";
import {
  LocalUploadTab,
  type StudioMoment,
} from "@/components/creator/LocalUploadTab";

dayjs.extend(utc);
dayjs.extend(timezone);

const DRAFT_STORAGE_KEY = "tet-recap-draft-v1";
const UPLOAD_CONCURRENCY = 5;
const SLUG_REGEX = /^[a-z0-9-]{3,40}$/;

export interface SavedRecapRow {
  id: string;
  slug: string;
  data: RecapData;
  created_at: string;
  updated_at: string;
  expires_at: string | null;
}

export interface StudioUserInfo {
  id: string;
  email: string;
  name: string | null;
  avatarUrl: string | null;
}

export interface CreateStudioProps {
  supabaseConfigured: boolean;
  user: StudioUserInfo | null;
  initialRecaps: SavedRecapRow[];
}

interface StoredDraftMoment extends Omit<StudioMoment, "pendingFile"> {
  pendingFile?: Blob | File;
}

interface StoredDraft {
  slug: string;
  slugTouched: boolean;
  ownerName: string;
  vehicle: VehicleType;
  outfit: OutfitType;
  cardFrame: CardFrame;
  calligraphyWord: CalligraphyWord;
  introMessage: string;
  newYearWish: string;
  lockWishUntilNYE: boolean;
  enableTrend2026: boolean;
  moments: StoredDraftMoment[];
}

const DEFAULT_INTRO =
  "Cùng lên xe bon bon nhìn lại những khoảnh khắc rực rỡ nhất năm Bính Ngọ 2026 trước khi đón Giao thừa Đinh Mùi 2027 nhé!";
const DEFAULT_WISH =
  "Chúc năm mới Đinh Mùi 2027 thật nhiều sức khỏe, bình an, công việc hanh thông và mỗi ngày đều rực rỡ như nắng sớm ngày Tết!";

const VEHICLE_OPTIONS: ReadonlyArray<{
  id: VehicleType;
  label: string;
  desc: string;
}> = [
  { id: "xe-may", label: "Xe máy bon bon", desc: "Lượn phố chợ hoa cực chill" },
  { id: "o-to", label: "Ô tô chở Tết", desc: "Roadtrip vi vu khắp 3 miền" },
];

const OUTFIT_OPTIONS: ReadonlyArray<{
  id: OutfitType;
  label: string;
  desc: string;
}> = [
  { id: "ao-dai", label: "Áo dài truyền thống", desc: "Tươi tắn đón nắng xuân" },
  { id: "co-phuc", label: "Cổ phục Nhật Bình", desc: "Cổ tay ngũ sắc di sản" },
  { id: "ao-ba-ba", label: "Áo bà ba", desc: "Gần gũi đậm chất miền Tây" },
];

const FRAME_OPTIONS: ReadonlyArray<{
  id: CardFrame;
  label: string;
  className: string;
}> = [
  { id: "nang-som", label: "Giấy Nắng Sớm", className: "frame-nang-som" },
  { id: "son-mai", label: "Sơn Mài Đỏ Son", className: "frame-son-mai" },
  { id: "gom-men-lam", label: "Gốm Men Lam", className: "frame-gom-men-lam" },
  { id: "tho-cam", label: "Hoa Văn Thổ Cẩm", className: "frame-tho-cam" },
];

const CALLIGRAPHY_OPTIONS: ReadonlyArray<{
  word: CalligraphyWord;
  meaning: string;
}> = [
  { word: "An", meaning: "Bình an, thư thái" },
  { word: "Lộc", meaning: "Tài lộc, hanh thông" },
  { word: "Vững", meaning: "Vững vàng, bản lĩnh" },
  { word: "Đủ", meaning: "Đủ đầy, viên mãn" },
];

export function toVietnameseSlug(input: string): string {
  const normalized = input
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-");

  if (!normalized) return "";
  if (normalized.length < 3) {
    return `${normalized}-tet-2026`.slice(0, 40);
  }
  return normalized.slice(0, 40);
}

function sanitizeSlugInput(raw: string): string {
  return raw
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "-")
    .replace(/-{2,}/g, "-")
    .slice(0, 40);
}

function flattenChaptersToMoments(chapters: Chapter[]): StudioMoment[] {
  const list: StudioMoment[] = [];
  for (const chapter of chapters) {
    for (const m of chapter.moments) {
      list.push({
        ...m,
        seasonId: chapter.id,
        needsUpload: false,
      });
    }
  }
  return list;
}

function buildChaptersFromStudioMoments(moments: StudioMoment[]): Chapter[] {
  const buckets: Record<SeasonId, Moment[]> = {
    xuan: [],
    ha: [],
    thu: [],
    dong: [],
  };

  const sorted = [...moments].sort(
    (a, b) =>
      dayjs(a.takenAt).tz(VN_TIMEZONE).valueOf() -
      dayjs(b.takenAt).tz(VN_TIMEZONE).valueOf()
  );

  for (const m of sorted) {
    const cleanMoment: Moment = {
      id: m.id,
      imageUrl: m.imageUrl,
      caption: m.caption.slice(0, 240),
      takenAt: m.takenAt,
      ...(m.sender ? { sender: m.sender.slice(0, 60) } : {}),
      ...(m.trendTag ? { trendTag: m.trendTag.slice(0, 40) } : {}),
    };
    buckets[m.seasonId].push(cleanMoment);
  }

  return SEASON_CONFIG.map((cfg) => ({
    id: cfg.id,
    title: cfg.title,
    subtitle: cfg.defaultSubtitle,
    moments: buckets[cfg.id],
  }));
}

export function CreateStudio({
  supabaseConfigured,
  user,
  initialRecaps,
}: CreateStudioProps) {
  const router = useRouter();
  const createdBlobUrlsRef = useRef<string[]>([]);

  const [recaps, setRecaps] = useState<SavedRecapRow[]>(initialRecaps);
  const [editingRecapId, setEditingRecapId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Form fields
  const defaultName = user?.name || "";
  const [ownerName, setOwnerName] = useState<string>(defaultName);
  const [slug, setSlug] = useState<string>(
    defaultName ? toVietnameseSlug(defaultName) : ""
  );
  const [slugTouched, setSlugTouched] = useState<boolean>(false);
  const [introMessage, setIntroMessage] = useState<string>(DEFAULT_INTRO);
  const [newYearWish, setNewYearWish] = useState<string>(DEFAULT_WISH);
  const [vehicle, setVehicle] = useState<VehicleType>("xe-may");
  const [outfit, setOutfit] = useState<OutfitType>("ao-dai");
  const [cardFrame, setCardFrame] = useState<CardFrame>("nang-som");
  const [calligraphyWord, setCalligraphyWord] = useState<CalligraphyWord>("An");
  const [lockWishUntilNYE, setLockWishUntilNYE] = useState<boolean>(false);
  const [enableTrend2026, setEnableTrend2026] = useState<boolean>(true);
  const [moments, setMoments] = useState<StudioMoment[]>([]);

  // UI state
  const [photoTab, setPhotoTab] = useState<"local" | "locket">("local");
  const [draftHydrated, setDraftHydrated] = useState<boolean>(false);
  const [draftSavedBadge, setDraftSavedBadge] = useState<string | null>(null);
  const [isPreviewOpen, setIsPreviewOpen] = useState<boolean>(false);
  const [isPublishing, setIsPublishing] = useState<boolean>(false);
  const [publishProgress, setPublishProgress] = useState<string | null>(null);
  const [publishError, setPublishError] = useState<string | null>(null);
  const [publishedResult, setPublishedResult] = useState<{
    id: string;
    slug: string;
    url: string;
  } | null>(null);
  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const [siteOrigin, setSiteOrigin] = useState<string>("");
  const [signingOut, setSigningOut] = useState<boolean>(false);

  // Capture origin on client only (hydration-safe)
  useEffect(() => {
    setSiteOrigin(window.location.origin);
  }, []);

  // Revoke any object URLs created for local WebP previews on unmount
  useEffect(() => {
    const urls = createdBlobUrlsRef.current;
    return () => {
      for (const url of urls) {
        URL.revokeObjectURL(url);
      }
    };
  }, []);

  // Hydrate local draft from IndexedDB on mount
  useEffect(() => {
    let cancelled = false;

    async function hydrateDraft() {
      try {
        const stored = await get<StoredDraft>(DRAFT_STORAGE_KEY);
        if (cancelled || !stored) {
          setDraftHydrated(true);
          return;
        }

        setOwnerName(stored.ownerName ?? defaultName);
        setSlug(stored.slug ?? "");
        setSlugTouched(Boolean(stored.slugTouched));
        setIntroMessage(stored.introMessage ?? DEFAULT_INTRO);
        setNewYearWish(stored.newYearWish ?? DEFAULT_WISH);
        setVehicle(stored.vehicle ?? "xe-may");
        setOutfit(stored.outfit ?? "ao-dai");
        setCardFrame(stored.cardFrame ?? "nang-som");
        setCalligraphyWord(stored.calligraphyWord ?? "An");
        setLockWishUntilNYE(Boolean(stored.lockWishUntilNYE));
        setEnableTrend2026(
          typeof stored.enableTrend2026 === "boolean"
            ? stored.enableTrend2026
            : true
        );

        const restoredMoments: StudioMoment[] = [];
        for (const m of stored.moments ?? []) {
          const storedBlob = m.pendingFile;
          if (storedBlob instanceof Blob) {
            const freshUrl = URL.createObjectURL(storedBlob);
            createdBlobUrlsRef.current.push(freshUrl);
            const restoredFile =
              storedBlob instanceof File
                ? storedBlob
                : new File([storedBlob], `${m.id}.webp`, {
                    type: storedBlob.type || "image/webp",
                  });
            restoredMoments.push({
              ...m,
              imageUrl: freshUrl,
              pendingFile: restoredFile,
              needsUpload: true,
            });
          } else if (m.imageUrl && !m.imageUrl.startsWith("blob:")) {
            restoredMoments.push({
              ...m,
              pendingFile: undefined,
            });
          }
        }
        setMoments(restoredMoments);
      } catch {
        // Ignore IndexedDB unavailability (e.g. restricted private window)
      } finally {
        if (!cancelled) {
          setDraftHydrated(true);
        }
      }
    }

    void hydrateDraft();
    return () => {
      cancelled = true;
    };
  }, [defaultName]);

  // Auto-save draft to IndexedDB when editing a local draft
  useEffect(() => {
    if (!draftHydrated || editingRecapId) return;

    const timer = window.setTimeout(() => {
      const payload: StoredDraft = {
        slug,
        slugTouched,
        ownerName,
        vehicle,
        outfit,
        cardFrame,
        calligraphyWord,
        introMessage,
        newYearWish,
        lockWishUntilNYE,
        enableTrend2026,
        moments,
      };
      void set(DRAFT_STORAGE_KEY, payload)
        .then(() => {
          setDraftSavedBadge("Đã lưu nháp cục bộ");
        })
        .catch(() => {
          // Silently ignore storage quota errors
        });
    }, 500);

    return () => window.clearTimeout(timer);
  }, [
    draftHydrated,
    editingRecapId,
    slug,
    slugTouched,
    ownerName,
    vehicle,
    outfit,
    cardFrame,
    calligraphyWord,
    introMessage,
    newYearWish,
    lockWishUntilNYE,
    enableTrend2026,
    moments,
  ]);

  // Keep studio in 2026 Chợ Hoa theme when preview modal closes & handle Esc key
  useEffect(() => {
    if (!isPreviewOpen) {
      document.documentElement.dataset.era = "2026";
      return;
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setIsPreviewOpen(false);
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.documentElement.dataset.era = "2026";
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [isPreviewOpen]);

  const previewRecapData: RecapData = useMemo(
    () => ({
      ownerName: ownerName.trim() || "Bạn mình",
      vehicle,
      outfit,
      cardFrame,
      calligraphyWord,
      introMessage: introMessage.trim() || DEFAULT_INTRO,
      newYearWish: newYearWish.trim() || DEFAULT_WISH,
      lockWishUntilNYE,
      enableTrend2026,
      chapters: buildChaptersFromStudioMoments(moments),
    }),
    [
      ownerName,
      vehicle,
      outfit,
      cardFrame,
      calligraphyWord,
      introMessage,
      newYearWish,
      lockWishUntilNYE,
      enableTrend2026,
      moments,
    ]
  );

  const isSlugValid = SLUG_REGEX.test(slug);

  function handleOwnerNameChange(nextName: string) {
    setOwnerName(nextName);
    if (!slugTouched && !editingRecapId) {
      setSlug(toVietnameseSlug(nextName));
    }
  }

  function handleAddLocalMoments(newMoments: StudioMoment[]) {
    for (const m of newMoments) {
      if (m.imageUrl.startsWith("blob:")) {
        createdBlobUrlsRef.current.push(m.imageUrl);
      }
    }
    setMoments((prev) => [...prev, ...newMoments]);
  }

  function handleAddLocketMoments(locketMoments: Moment[]) {
    setMoments((prev) => {
      const existing = new Set(prev.map((m) => m.id));
      const added: StudioMoment[] = [];
      for (const m of locketMoments) {
        if (existing.has(m.id)) continue;
        added.push({
          ...m,
          seasonId: getSeasonByDate(m.takenAt),
          needsUpload: true,
        });
      }
      return [...prev, ...added];
    });
    setPhotoTab("local");
  }

  function handleUpdateMoment(id: string, patch: Partial<StudioMoment>) {
    setMoments((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
    );
  }

  function handleRemoveMoment(id: string) {
    setMoments((prev) => prev.filter((item) => item.id !== id));
  }

  function handleLoadSamplePhotos() {
    const parsed = RecapDataSchema.safeParse(ownerSampleRecap);
    if (!parsed.success) return;
    const sampleMoments = flattenChaptersToMoments(parsed.data.chapters);
    setMoments(sampleMoments);
    setPhotoTab("local");
  }

  function handleLoadExistingRecap(row: SavedRecapRow) {
    setEditingRecapId(row.id);
    setSlug(row.slug);
    setSlugTouched(true);
    setOwnerName(row.data.ownerName);
    setVehicle(row.data.vehicle);
    setOutfit(row.data.outfit);
    setCardFrame(row.data.cardFrame);
    setCalligraphyWord(row.data.calligraphyWord);
    setIntroMessage(row.data.introMessage);
    setNewYearWish(row.data.newYearWish);
    setLockWishUntilNYE(row.data.lockWishUntilNYE);
    setEnableTrend2026(row.data.enableTrend2026);
    setMoments(flattenChaptersToMoments(row.data.chapters));
    setPublishError(null);
    setDraftSavedBadge(`Đang sửa /r/${row.slug}`);
  }

  async function handleResetDraft() {
    setEditingRecapId(null);
    setOwnerName(defaultName);
    setSlug(defaultName ? toVietnameseSlug(defaultName) : "");
    setSlugTouched(false);
    setIntroMessage(DEFAULT_INTRO);
    setNewYearWish(DEFAULT_WISH);
    setVehicle("xe-may");
    setOutfit("ao-dai");
    setCardFrame("nang-som");
    setCalligraphyWord("An");
    setLockWishUntilNYE(false);
    setEnableTrend2026(true);
    setMoments([]);
    setPublishError(null);
    try {
      await del(DRAFT_STORAGE_KEY);
      setDraftSavedBadge("Đã tạo bản nháp mới");
    } catch {
      // Ignore
    }
  }

  async function handleDeleteRecap(id: string) {
    setDeletingId(id);
    setPublishError(null);
    try {
      const res = await fetch(`/api/recaps?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setPublishError(body.error || "Không thể xóa bản Recap lúc này.");
        return;
      }

      setRecaps((prev) => prev.filter((item) => item.id !== id));
      if (editingRecapId === id) {
        setEditingRecapId(null);
      }
      setConfirmDeleteId(null);
    } catch {
      setPublishError("Lỗi kết nối khi xóa bản Recap.");
    } finally {
      setDeletingId(null);
    }
  }

  async function handleSignOut() {
    const supabase = createClient();
    if (!supabase) {
      router.push("/login");
      return;
    }
    setSigningOut(true);
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  async function handlePublish() {
    setPublishError(null);

    if (!supabaseConfigured || !user) {
      setPublishError(
        "Cần cấu hình Supabase và đăng nhập Google để xuất bản link công khai /r/[slug]. Bạn vẫn có thể bấm 'Xem trước trực tiếp' ngay bây giờ!"
      );
      return;
    }

    const cleanSlug = sanitizeSlugInput(slug);
    setSlug(cleanSlug);
    if (!SLUG_REGEX.test(cleanSlug)) {
      setPublishError(
        "Đường dẫn (slug) phải dài 3–40 ký tự, chỉ gồm chữ thường không dấu, số và dấu gạch ngang (-)."
      );
      return;
    }

    if (!ownerName.trim()) {
      setPublishError("Vui lòng nhập tên hiển thị của chủ chuyến xe.");
      return;
    }

    if (!introMessage.trim() || !newYearWish.trim()) {
      setPublishError("Vui lòng nhập đầy đủ lời mở đầu và lời chúc Giao thừa.");
      return;
    }

    setIsPublishing(true);

    try {
      const pendingIndices: number[] = [];
      for (let i = 0; i < moments.length; i++) {
        if (moments[i].needsUpload) {
          pendingIndices.push(i);
        }
      }

      const workingMoments = [...moments];

      if (pendingIndices.length > 0) {
        const totalPending = pendingIndices.length;
        let completedCount = 0;
        setPublishProgress(`Đang tải lên 0/${totalPending} ảnh...`);

        for (
          let start = 0;
          start < totalPending;
          start += UPLOAD_CONCURRENCY
        ) {
          const batch = pendingIndices.slice(start, start + UPLOAD_CONCURRENCY);
          await Promise.all(
            batch.map(async (momentIdx) => {
              const item = workingMoments[momentIdx];
              const source = item.pendingFile ?? item.imageUrl;
              const publicUrl = await uploadMomentPhotoToSupabase(
                source,
                user.id
              );

              workingMoments[momentIdx] = {
                ...item,
                imageUrl: publicUrl,
                pendingFile: undefined,
                needsUpload: false,
              };

              completedCount += 1;
              setPublishProgress(
                `Đang tải lên ${completedCount}/${totalPending} ảnh...`
              );
            })
          );

          // Persist completed batch URLs into state so any later retry resumes cleanly
          setMoments([...workingMoments]);
        }
      }

      const finalData: RecapData = {
        ownerName: ownerName.trim(),
        vehicle,
        outfit,
        cardFrame,
        calligraphyWord,
        introMessage: introMessage.trim(),
        newYearWish: newYearWish.trim(),
        lockWishUntilNYE,
        enableTrend2026,
        chapters: buildChaptersFromStudioMoments(workingMoments),
      };

      const validation = RecapDataSchema.safeParse(finalData);
      if (!validation.success) {
        setPublishError(
          validation.error.issues[0]?.message ||
            "Dữ liệu bản Recap chưa hợp lệ. Hãy kiểm tra lại các trường thông tin."
        );
        return;
      }

      setPublishProgress("Đang lưu bản Recap và tạo đường dẫn chia sẻ...");

      const res = await fetch("/api/recaps", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          id: editingRecapId ?? undefined,
          slug: cleanSlug,
          data: validation.data,
        }),
      });

      const payload = (await res.json().catch(() => ({}))) as {
        id?: string;
        slug?: string;
        url?: string;
        error?: string;
      };

      if (!res.ok || !payload.id || !payload.slug || !payload.url) {
        setPublishError(
          payload.error || "Không thể xuất bản Recap lúc này. Vui lòng thử lại."
        );
        return;
      }

      const nowIso = new Date().toISOString();
      const savedRow: SavedRecapRow = {
        id: payload.id,
        slug: payload.slug,
        data: validation.data,
        created_at: nowIso,
        updated_at: nowIso,
        expires_at: null,
      };

      setRecaps((prev) => {
        const exists = prev.some((r) => r.id === savedRow.id);
        if (exists) {
          return prev.map((r) => (r.id === savedRow.id ? savedRow : r));
        }
        return [savedRow, ...prev].slice(0, 2);
      });

      setEditingRecapId(payload.id);
      setPublishedResult({
        id: payload.id,
        slug: payload.slug,
        url: payload.url,
      });
      setCopiedLink(false);
    } catch (err) {
      setPublishError(
        err instanceof Error
          ? err.message
          : "Đã xảy ra lỗi khi tải ảnh hoặc lưu bản Recap."
      );
    } finally {
      setIsPublishing(false);
      setPublishProgress(null);
    }
  }

  const shareableFullUrl = publishedResult
    ? `${siteOrigin}${publishedResult.url}`
    : "";

  async function handleCopyShareLink() {
    if (!shareableFullUrl) return;
    try {
      await navigator.clipboard.writeText(shareableFullUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      // Fallback: ignore
    }
  }

  async function handleNativeShare() {
    if (!publishedResult || !shareableFullUrl) return;
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({
          title: `Chuyến xe Tết 2026 của ${ownerName || "mình"} — Bon Bon Chở Tết`,
          text: "Cùng lên xe nhìn lại năm Bính Ngọ 2026 và đếm ngược Giao thừa Đinh Mùi 2027 nhé!",
          url: shareableFullUrl,
        });
        return;
      } catch {
        // User cancelled or share failed; fall back to copy
      }
    }
    await handleCopyShareLink();
  }

  return (
    <div className="min-h-screen bg-[#FFFBF0] pb-28 text-[#231F20]">
      {/* Top sticky header */}
      <header className="sticky top-0 z-30 border-b-2 border-[#231F20] bg-[#FFFBF0]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#231F20] bg-[#FFF4DA] px-3 py-1.5 text-xs font-bold text-[#231F20] shadow-festive-sm transition-transform hover:-translate-y-0.5"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Trang mẫu
            </Link>

            <div>
              <h1 className="font-display text-lg font-extrabold leading-tight sm:text-xl">
                Xưởng Chở Tết 2026
              </h1>
              <p className="text-[11px] font-medium text-[#5C534E]">
                {draftSavedBadge || "Tạo Recap Bính Ngọ → Đinh Mùi 2027"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {user ? (
              <>
                <div className="flex items-center gap-2 rounded-full border-2 border-[#231F20] bg-white py-1 pl-1.5 pr-3">
                  {user.avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={user.avatarUrl}
                      alt={user.name || user.email}
                      className="h-7 w-7 rounded-full border border-[#231F20] object-cover"
                    />
                  ) : (
                    <span className="flex h-7 w-7 items-center justify-center rounded-full border border-[#231F20] bg-[#FFB703] font-display text-xs font-extrabold">
                      {(user.name || user.email || "U").charAt(0).toUpperCase()}
                    </span>
                  )}
                  <span className="max-w-[140px] truncate text-xs font-semibold sm:max-w-[200px]">
                    {user.email}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={handleSignOut}
                  disabled={signingOut}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border-2 border-[#231F20] bg-white px-3 py-1.5 text-xs font-bold text-[#231F20] hover:bg-[#FFF5F6] hover:text-[#E63946]"
                >
                  {signingOut ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <LogOut className="h-3.5 w-3.5" />
                  )}
                  <span className="hidden sm:inline">Đăng xuất</span>
                </button>
              </>
            ) : (
              <Link
                href="/login"
                className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#231F20] bg-[#E63946] px-4 py-1.5 text-xs font-bold text-white shadow-festive-sm"
              >
                Đăng nhập Google
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 pt-6 sm:px-6">
        {/* Missing Supabase env setup banner */}
        {!supabaseConfigured && (
          <div className="rounded-2xl border-2 border-[#231F20] bg-[#FFF4DA] p-4 shadow-festive-sm">
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#FF6B2B]" />
              <div className="text-xs leading-relaxed sm:text-sm">
                <p className="font-display font-extrabold text-[#231F20]">
                  Chế độ bản nháp cục bộ (Supabase chưa được cấu hình)
                </p>
                <p className="mt-0.5 text-[#5C534E]">
                  Bạn vẫn có thể tự do tải ảnh, sắp xếp 4 mùa, lưu nháp trên máy
                  và bấm <strong>Xem trước trực tiếp</strong> toàn màn hình. Để
                  xuất bản link công khai{" "}
                  <code className="rounded bg-white px-1 py-0.5 font-mono text-xs">
                    /r/[slug]
                  </code>
                  , hãy điền biến Supabase vào{" "}
                  <code className="font-mono">.env.local</code>.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Existing saved recaps management strip */}
        {recaps.length > 0 && (
          <section className="rounded-3xl border-2 border-[#231F20] bg-white p-5 shadow-festive-sm">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-base font-extrabold">
                Chuyến xe đã xuất bản của bạn ({recaps.length}/2)
              </h2>

              <button
                type="button"
                onClick={handleResetDraft}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border-2 border-[#231F20] bg-[#FFF4DA] px-3 py-1.5 text-xs font-bold text-[#231F20] hover:bg-[#FFB703]"
              >
                <Plus className="h-3.5 w-3.5" />
                {editingRecapId ? "Chuyển sang tạo bản mới" : "Tạo mới từ đầu"}
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {recaps.map((row) => {
                const isEditing = editingRecapId === row.id;
                const totalCount = row.data.chapters.reduce(
                  (sum, ch) => sum + ch.moments.length,
                  0
                );

                return (
                  <div
                    key={row.id}
                    className={`flex flex-col justify-between gap-3 rounded-2xl border-2 p-4 ${
                      isEditing
                        ? "border-[#E63946] bg-[#FFF5F6]"
                        : "border-[#231F20] bg-[#FFFBF0]"
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display text-base font-extrabold text-[#231F20]">
                          {row.data.ownerName}
                        </span>
                        {isEditing && (
                          <span className="rounded-full border border-[#231F20] bg-[#E63946] px-2 py-0.5 text-[10px] font-bold text-white">
                            Đang sửa
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 font-mono text-xs font-semibold text-[#1D4E89]">
                        /r/{row.slug}
                      </p>
                      <p className="mt-1 text-xs text-[#5C534E]">
                        {totalCount} khoảnh khắc • Chữ thư pháp &ldquo;
                        {row.data.calligraphyWord}&rdquo;
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleLoadExistingRecap(row)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg border-2 border-[#231F20] bg-white px-3 py-1.5 text-xs font-bold hover:bg-[#FFB703]"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        Chỉnh sửa
                      </button>

                      <Link
                        href={`/r/${row.slug}`}
                        target="_blank"
                        className="inline-flex items-center gap-1 rounded-lg border-2 border-[#231F20] bg-[#FFF4DA] px-3 py-1.5 text-xs font-bold hover:bg-[#FFB703]"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Mở link
                      </Link>

                      {confirmDeleteId === row.id ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={deletingId === row.id}
                            onClick={() => handleDeleteRecap(row.id)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border-2 border-[#231F20] bg-[#E63946] px-2.5 py-1.5 text-xs font-bold text-white"
                          >
                            {deletingId === row.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              "Xác nhận xóa"
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="cursor-pointer rounded-lg border border-[#231F20]/40 bg-white px-2 py-1.5 text-xs font-semibold"
                          >
                            Hủy
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(row.id)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#231F20]/40 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#E63946] hover:border-[#E63946]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Xóa
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Section 1 & 2: Two-column core configuration */}
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left column: Identity, Slug, Messages */}
          <section className="space-y-5 rounded-3xl border-2 border-[#231F20] bg-white p-5 shadow-festive sm:p-6 lg:col-span-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-xl font-extrabold text-[#231F20]">
                1. Thông tin chuyến xe
              </h2>
              <button
                type="button"
                onClick={handleResetDraft}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#231F20]/30 px-2.5 py-1 text-xs font-semibold text-[#5C534E] hover:border-[#231F20] hover:text-[#231F20]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Đặt lại
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label
                  htmlFor="owner-name"
                  className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[#5C534E]"
                >
                  Tên chủ chuyến xe <span className="text-[#E63946]">*</span>
                </label>
                <input
                  id="owner-name"
                  type="text"
                  maxLength={50}
                  value={ownerName}
                  onChange={(e) => handleOwnerNameChange(e.target.value)}
                  placeholder="VD: Minh Khôi, Gia đình Bé Bông..."
                  className="w-full rounded-xl border-2 border-[#231F20] bg-[#FFFBF0] px-3.5 py-2.5 text-sm font-semibold text-[#231F20] outline-none focus:bg-white focus:ring-2 focus:ring-[#FFB703]"
                />
              </div>

              <div>
                <label
                  htmlFor="recap-slug"
                  className="mb-1.5 flex items-center justify-between text-xs font-bold uppercase tracking-wide text-[#5C534E]"
                >
                  <span>
                    Đường dẫn chia sẻ (slug){" "}
                    <span className="text-[#E63946]">*</span>
                  </span>
                  <span className="font-mono text-[11px] font-semibold normal-case text-[#1D4E89]">
                    3–40 ký tự a-z, 0-9, -
                  </span>
                </label>
                <div className="flex overflow-hidden rounded-xl border-2 border-[#231F20] bg-[#FFFBF0] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#FFB703]">
                  <span className="flex items-center border-r-2 border-[#231F20] bg-[#FFF4DA] px-3 font-mono text-xs font-bold text-[#5C534E]">
                    /r/
                  </span>
                  <input
                    id="recap-slug"
                    type="text"
                    maxLength={40}
                    value={slug}
                    onChange={(e) => {
                      setSlugTouched(true);
                      setSlug(sanitizeSlugInput(e.target.value));
                    }}
                    placeholder="minh-khoi-2026"
                    className="w-full bg-transparent px-3 py-2.5 font-mono text-sm font-semibold text-[#231F20] outline-none"
                  />
                </div>
                {slug.length > 0 && !isSlugValid && (
                  <p className="mt-1 text-xs font-semibold text-[#E63946]">
                    Slug cần dài ít nhất 3 ký tự, chỉ gồm chữ thường không dấu,
                    số và dấu gạch ngang.
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="intro-message"
                  className="mb-1.5 flex items-center justify-between text-xs font-bold uppercase tracking-wide text-[#5C534E]"
                >
                  <span>Lời mời lên xe (Màn hình mở đầu)</span>
                  <span className="font-mono text-[11px] font-normal">
                    {introMessage.length}/300
                  </span>
                </label>
                <textarea
                  id="intro-message"
                  rows={3}
                  maxLength={300}
                  value={introMessage}
                  onChange={(e) => setIntroMessage(e.target.value)}
                  className="w-full resize-none rounded-xl border-2 border-[#231F20] bg-[#FFFBF0] px-3.5 py-2.5 text-sm leading-relaxed text-[#231F20] outline-none focus:bg-white focus:ring-2 focus:ring-[#FFB703]"
                />
              </div>

              <div>
                <label
                  htmlFor="new-year-wish"
                  className="mb-1.5 flex items-center justify-between text-xs font-bold uppercase tracking-wide text-[#5C534E]"
                >
                  <span>Lời chúc Giao thừa Đinh Mùi 2027</span>
                  <span className="font-mono text-[11px] font-normal">
                    {newYearWish.length}/600
                  </span>
                </label>
                <textarea
                  id="new-year-wish"
                  rows={4}
                  maxLength={600}
                  value={newYearWish}
                  onChange={(e) => setNewYearWish(e.target.value)}
                  className="w-full resize-none rounded-xl border-2 border-[#231F20] bg-[#FFFBF0] px-3.5 py-2.5 text-sm leading-relaxed text-[#231F20] outline-none focus:bg-white focus:ring-2 focus:ring-[#FFB703]"
                />
              </div>
            </div>
          </section>

          {/* Right column: Vehicle, Outfit, CardFrame, Calligraphy, Toggles */}
          <section className="space-y-5 rounded-3xl border-2 border-[#231F20] bg-white p-5 shadow-festive sm:p-6 lg:col-span-6">
            <h2 className="font-display text-xl font-extrabold text-[#231F20]">
              2. Phong cách chuyến xe &amp; Thiệp Giao thừa
            </h2>

            {/* Vehicle */}
            <div>
              <p className="mb-2 text-xs font-bold uppercase tracking-wide text-[#5C534E]">
                Phương tiện bon bon
              </p>
              <div className="grid grid-cols-2 gap-3">
                {VEHICLE_OPTIONS.map((opt) => {
                  const active = vehicle === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setVehicle(opt.id)}
                      className={`flex cursor-pointer items-center gap-3 rounded-2xl border-2 border-[#231F20] p-3 text-left transition-all ${
                        active
                          ? "bg-[#FFB703] shadow-festive-sm"
                          : "bg-[#FFFBF0] hover:bg-[#FFF4DA]"
                      }`}
                    >
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-[#231F20] bg-white">
                        {opt.id === "xe-may" ? (
                          <Bike className="h-5 w-5 text-[#E63946]" />
                        ) : (
                          <Car className="h-5 w-5 text-[#1D4E89]" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <p className="font-display text-sm font-extrabold">
                          {opt.label}
                        </p>
                        <p className="truncate text-[11px] text-[#231F20]/75">
                          {opt.desc}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Outfit */}
            <div>
              <p className="mb-2 text-xs font-bold uppercase tracking-wide text-[#5C534E]">
                Trang phục diện Tết
              </p>
              <div className="grid grid-cols-3 gap-2.5">
                {OUTFIT_OPTIONS.map((opt) => {
                  const active = outfit === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setOutfit(opt.id)}
                      className={`cursor-pointer rounded-2xl border-2 border-[#231F20] p-3 text-left transition-all ${
                        active
                          ? "bg-[#E63946] text-white shadow-festive-sm"
                          : "bg-[#FFFBF0] text-[#231F20] hover:bg-[#FFF4DA]"
                      }`}
                    >
                      <p className="font-display text-xs font-extrabold sm:text-sm">
                        {opt.label}
                      </p>
                      <p
                        className={`mt-0.5 text-[10px] leading-snug ${
                          active ? "text-white/90" : "text-[#5C534E]"
                        }`}
                      >
                        {opt.desc}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 4 Material CardFrames */}
            <div>
              <p className="mb-2 text-xs font-bold uppercase tracking-wide text-[#5C534E]">
                Chất liệu khung thiệp mặc định
              </p>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {FRAME_OPTIONS.map((frame) => {
                  const active = cardFrame === frame.id;
                  return (
                    <button
                      key={frame.id}
                      type="button"
                      onClick={() => setCardFrame(frame.id)}
                      className={`relative flex h-20 cursor-pointer flex-col items-center justify-center rounded-xl p-2 text-center transition-transform ${frame.className} ${
                        active
                          ? "scale-[1.03] ring-4 ring-[#FFB703]"
                          : "opacity-85 hover:opacity-100"
                      }`}
                    >
                      {active && (
                        <span className="absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full border-2 border-[#231F20] bg-[#1B998B] text-white">
                          <Check className="h-3.5 w-3.5" />
                        </span>
                      )}
                      <span className="font-display text-xs font-extrabold leading-tight">
                        {frame.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Calligraphy word */}
            <div>
              <p className="mb-2 text-xs font-bold uppercase tracking-wide text-[#5C534E]">
                Chữ Thư Pháp chủ đạo trên thiệp
              </p>
              <div className="grid grid-cols-4 gap-2.5">
                {CALLIGRAPHY_OPTIONS.map((item) => {
                  const active = calligraphyWord === item.word;
                  return (
                    <button
                      key={item.word}
                      type="button"
                      onClick={() => setCalligraphyWord(item.word)}
                      className={`cursor-pointer rounded-2xl border-2 border-[#231F20] px-2 py-2.5 text-center transition-all ${
                        active
                          ? "bg-[#FFF4DA] ring-2 ring-[#E63946] shadow-festive-sm"
                          : "bg-white hover:bg-[#FFFBF0]"
                      }`}
                    >
                      <span className="block font-calligraphy text-2xl font-bold text-[#E63946] sm:text-3xl">
                        {item.word}
                      </span>
                      <span className="mt-0.5 block text-[10px] font-semibold text-[#5C534E]">
                        {item.meaning}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2 Toggle switches */}
            <div className="space-y-3 pt-1">
              <label className="flex cursor-pointer items-start justify-between gap-3 rounded-2xl border-2 border-[#231F20] bg-[#FFFBF0] p-3.5">
                <div className="flex items-start gap-2.5">
                  <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[#E63946]" />
                  <div>
                    <span className="block font-display text-sm font-extrabold text-[#231F20]">
                      Khóa lời chúc đến đúng 00:00
                    </span>
                    <span className="block text-xs text-[#5C534E]">
                      Giữ bí mật lời chúc thật tới đúng Giao thừa 06/02/2027 (bản
                      xem thử 5s vẫn giấu lời chúc).
                    </span>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={lockWishUntilNYE}
                  onChange={(e) => setLockWishUntilNYE(e.target.checked)}
                  className="mt-1 h-5 w-5 shrink-0 accent-[#E63946]"
                />
              </label>

              <label className="flex cursor-pointer items-start justify-between gap-3 rounded-2xl border-2 border-[#231F20] bg-[#FFFBF0] p-3.5">
                <div className="flex items-start gap-2.5">
                  <Flame className="mt-0.5 h-4 w-4 shrink-0 text-[#FF6B2B]" />
                  <div>
                    <span className="block font-display text-sm font-extrabold text-[#231F20]">
                      Bật Gia vị Trend 2026
                    </span>
                    <span className="block text-xs text-[#5C534E]">
                      <em>Bật để gửi bạn bè — Tắt để gửi gia đình</em>
                    </span>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={enableTrend2026}
                  onChange={(e) => setEnableTrend2026(e.target.checked)}
                  className="mt-1 h-5 w-5 shrink-0 accent-[#FF6B2B]"
                />
              </label>
            </div>
          </section>
        </div>

        {/* Section 3: Moments manager (Local Upload & Locket Sync) */}
        <section className="rounded-3xl border-2 border-[#231F20] bg-white p-5 shadow-festive sm:p-6">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-extrabold text-[#231F20]">
                3. Ảnh kỷ niệm 4 mùa ({moments.length} khoảnh khắc)
              </h2>
              <p className="mt-0.5 text-xs text-[#5C534E]">
                Không giới hạn số lượng ảnh • Mỗi ảnh tự động phân bổ vào Xuân –
                Hạ – Thu – Đông theo ngày chụp, bạn có thể đổi mùa và thêm chú
                thích bất kỳ lúc nào.
              </p>
            </div>

            <button
              type="button"
              onClick={handleLoadSamplePhotos}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border-2 border-[#231F20] bg-[#FFF4DA] px-3.5 py-2 text-xs font-bold text-[#231F20] shadow-festive-sm transition-transform hover:-translate-y-0.5"
            >
              <Camera className="h-4 w-4 text-[#E63946]" />
              Nạp 12 ảnh mẫu thử
            </button>
          </div>

          {/* Tabs */}
          <div className="mb-5 flex flex-wrap gap-2 border-b-2 border-[#231F20]/15 pb-4">
            <button
              type="button"
              onClick={() => setPhotoTab("local")}
              className={`inline-flex cursor-pointer items-center gap-2 rounded-xl border-2 border-[#231F20] px-4 py-2 font-display text-sm font-extrabold transition-all ${
                photoTab === "local"
                  ? "bg-[#E63946] text-white shadow-festive-sm"
                  : "bg-[#FFFBF0] text-[#231F20] hover:bg-[#FFF4DA]"
              }`}
            >
              <Upload className="h-4 w-4" />
              Tải ảnh từ máy &amp; Quản lý ({moments.length})
            </button>

            <button
              type="button"
              onClick={() => setPhotoTab("locket")}
              className={`inline-flex cursor-pointer items-center gap-2 rounded-xl border-2 border-[#231F20] px-4 py-2 font-display text-sm font-extrabold transition-all ${
                photoTab === "locket"
                  ? "bg-[#FFB703] text-[#231F20] shadow-festive-sm"
                  : "bg-[#FFFBF0] text-[#231F20] hover:bg-[#FFF4DA]"
              }`}
            >
              <KeyRound className="h-4 w-4" />
              Đồng bộ tất cả ảnh Locket
            </button>
          </div>

          {photoTab === "local" ? (
            <LocalUploadTab
              moments={moments}
              enableTrend2026={enableTrend2026}
              onAddMoments={handleAddLocalMoments}
              onUpdateMoment={handleUpdateMoment}
              onRemoveMoment={handleRemoveMoment}
            />
          ) : (
            <LocketSyncTab
              existingIds={moments.map((m) => m.id)}
              onAddMoments={handleAddLocketMoments}
              onSwitchToLocalUpload={() => setPhotoTab("local")}
            />
          )}
        </section>

        {/* Inline publish error */}
        {publishError && (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-2xl border-2 border-[#E63946] bg-[#FFF5F6] p-4 text-sm text-[#9B1C26]"
          >
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#E63946]" />
            <p className="font-semibold leading-relaxed">{publishError}</p>
          </div>
        )}
      </main>

      {/* Bottom sticky action bar */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t-2 border-[#231F20] bg-[#FFFBF0]/95 px-4 py-3 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div className="hidden text-xs text-[#5C534E] sm:block">
            {publishProgress ? (
              <span className="inline-flex items-center gap-2 font-bold text-[#1D4E89]">
                <Loader2 className="h-4 w-4 animate-spin" />
                {publishProgress}
              </span>
            ) : (
              <span>
                Link dự kiến:{" "}
                <strong className="font-mono text-[#231F20]">
                  /r/{slug || "ten-cua-ban"}
                </strong>
              </span>
            )}
          </div>

          <div className="flex w-full flex-wrap items-center justify-end gap-2.5 sm:w-auto">
            <button
              type="button"
              onClick={() => setIsPreviewOpen(true)}
              className="inline-flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-[#231F20] bg-[#FFF4DA] px-4 py-2.5 font-display text-sm font-extrabold text-[#231F20] shadow-festive-sm transition-transform hover:-translate-y-0.5 sm:flex-none"
            >
              <Eye className="h-4 w-4" />
              Xem trước trực tiếp
            </button>

            <button
              type="button"
              disabled={isPublishing}
              onClick={handlePublish}
              className="inline-flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-[#231F20] bg-[#E63946] px-5 py-2.5 font-display text-sm font-extrabold text-white shadow-festive-sm transition-transform hover:-translate-y-0.5 active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-60 sm:flex-none"
            >
              {isPublishing ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              <span>
                {isPublishing
                  ? publishProgress || "Đang xuất bản..."
                  : editingRecapId
                    ? "Cập nhật & Lấy link chia sẻ"
                    : "Xuất bản & Lấy link chia sẻ"}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Fullscreen Live Preview Modal */}
      {isPreviewOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Xem trước chuyến xe Tết"
          className="fixed inset-0 z-50 overflow-y-auto bg-[var(--bg-primary)]"
        >
          <div className="fixed right-4 top-4 z-[60] flex items-center gap-2">
            <span className="hidden rounded-full border-2 border-[#231F20] bg-[#FFB703] px-3 py-1.5 font-display text-xs font-extrabold text-[#231F20] shadow-festive-sm sm:inline-flex">
              Chế độ xem trước trực tiếp
            </span>
            <button
              type="button"
              onClick={() => setIsPreviewOpen(false)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border-2 border-[#231F20] bg-white px-4 py-2 font-display text-xs font-extrabold text-[#231F20] shadow-festive-sm hover:bg-[#FFF5F6]"
            >
              <X className="h-4 w-4 text-[#E63946]" />
              Đóng xem trước
            </button>
          </div>

          <RecapExperience
            data={previewRecapData}
            slug={slug || "preview"}
            isPreview
          />
        </div>
      )}

      {/* Shareable Link Dialog after publishing */}
      {publishedResult && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Xuất bản thành công"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#231F20]/70 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-md rounded-3xl border-2 border-[#231F20] bg-[#FFFBF0] p-6 shadow-festive">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl border-2 border-[#231F20] bg-[#1B998B] text-white shadow-festive-sm">
                  <CheckCircle2 className="h-6 w-6" />
                </span>
                <div>
                  <h3 className="font-display text-xl font-extrabold text-[#231F20]">
                    Chuyến xe đã lăn bánh!
                  </h3>
                  <p className="text-xs text-[#5C534E]">
                    Gửi ngay đường dẫn này cho người thân &amp; bạn bè
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setPublishedResult(null)}
                aria-label="Đóng hộp thoại"
                className="cursor-pointer rounded-xl border-2 border-[#231F20] bg-white p-1.5 hover:bg-[#FFF4DA]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 flex items-center gap-2 rounded-2xl border-2 border-[#231F20] bg-white p-2.5">
              <Link2 className="h-4 w-4 shrink-0 text-[#1D4E89]" />
              <input
                type="text"
                readOnly
                value={shareableFullUrl || publishedResult.url}
                className="w-full bg-transparent font-mono text-xs font-bold text-[#231F20] outline-none"
              />
              <button
                type="button"
                onClick={handleCopyShareLink}
                className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-xl border-2 border-[#231F20] bg-[#FFB703] px-3 py-1.5 text-xs font-extrabold text-[#231F20]"
              >
                {copiedLink ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    Đã chép
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Chép
                  </>
                )}
              </button>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={handleNativeShare}
                className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border-2 border-[#231F20] bg-[#FFF4DA] px-4 py-2.5 font-display text-sm font-extrabold text-[#231F20] shadow-festive-sm"
              >
                <Share2 className="h-4 w-4" />
                Chia sẻ ngay
              </button>

              <Link
                href={publishedResult.url}
                target="_blank"
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border-2 border-[#231F20] bg-[#E63946] px-4 py-2.5 font-display text-sm font-extrabold text-white shadow-festive-sm"
              >
                <Sparkles className="h-4 w-4" />
                Mở trang Recap
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
