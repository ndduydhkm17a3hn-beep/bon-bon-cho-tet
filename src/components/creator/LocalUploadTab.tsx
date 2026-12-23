"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from "react";
import {
  Calendar,
  ChevronDown,
  FolderOpen,
  ImagePlus,
  Loader2,
  Tag,
  Trash2,
  Upload,
} from "lucide-react";
import { POLAROID_TREND_TAGS } from "@/data/trends-2026";
import {
  compressToWebp,
  extractPhotoDateIso,
} from "@/lib/image-utils";
import {
  formatVietnameseDate,
  getSeasonByDate,
  SEASON_CONFIG,
} from "@/lib/lunar-seasons";
import type { Moment, SeasonId } from "@/types/recap";

export interface StudioMoment extends Moment {
  seasonId: SeasonId;
  /** Local WebP File waiting to be uploaded to Supabase Storage on publish */
  pendingFile?: File;
  /** True if imageUrl still needs upload to Supabase Storage */
  needsUpload?: boolean;
}

interface LocalUploadTabProps {
  moments: StudioMoment[];
  enableTrend2026: boolean;
  onAddMoments: (newMoments: StudioMoment[]) => void;
  onUpdateMoment: (id: string, patch: Partial<StudioMoment>) => void;
  onRemoveMoment: (id: string) => void;
}

const LIST_PAGE_SIZE = 24;

const SEASON_SHORT_LABEL: Record<SeasonId, string> = {
  xuan: "Xuân (Chặng I)",
  ha: "Hạ (Chặng II)",
  thu: "Thu (Chặng III)",
  dong: "Đông (Chặng IV)",
};

function getDisplayImageUrl(moment: StudioMoment): string {
  if (
    moment.needsUpload &&
    !moment.pendingFile &&
    moment.imageUrl.startsWith("https://")
  ) {
    return `/api/locket/proxy-image?url=${encodeURIComponent(moment.imageUrl)}`;
  }
  return moment.imageUrl;
}

export function LocalUploadTab({
  moments,
  enableTrend2026,
  onAddMoments,
  onUpdateMoment,
  onRemoveMoment,
}: LocalUploadTabProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [seasonFilter, setSeasonFilter] = useState<SeasonId | "all">("all");
  const [visibleCount, setVisibleCount] = useState<number>(LIST_PAGE_SIZE);

  // Set non-standard folder selection attributes cleanly on client mount
  useEffect(() => {
    const input = folderInputRef.current;
    if (!input) return;
    input.setAttribute("webkitdirectory", "");
    input.setAttribute("directory", "");
  }, []);

  async function processFiles(fileList: FileList | File[]) {
    const files = Array.from(fileList).filter((file) =>
      file.type.startsWith("image/")
    );
    if (files.length === 0) {
      setStatusMessage("Vui lòng chọn tệp hình ảnh (JPG, PNG, WebP, HEIC...).");
      return;
    }

    setIsProcessing(true);
    setStatusMessage(
      `Đang đọc ngày chụp EXIF và nén ${files.length} ảnh sang WebP...`
    );

    const created: StudioMoment[] = [];

    for (let i = 0; i < files.length; i++) {
      const rawFile = files[i];
      if (files.length > 5 && i % 3 === 0) {
        setStatusMessage(
          `Đang nén ảnh ${i + 1}/${files.length} sang WebP...`
        );
      }

      try {
        const takenAt = await extractPhotoDateIso(rawFile);
        const compressedFile = await compressToWebp(rawFile);
        const objectUrl = URL.createObjectURL(compressedFile);
        const seasonId = getSeasonByDate(takenAt);

        created.push({
          id: `local-${crypto.randomUUID()}`,
          imageUrl: objectUrl,
          caption: "",
          takenAt,
          seasonId,
          pendingFile: compressedFile,
          needsUpload: true,
        });
      } catch {
        // Skip unreadable image without aborting remaining files
      }
    }

    if (created.length > 0) {
      onAddMoments(created);
    }

    setIsProcessing(false);
    if (created.length > 0) {
      setStatusMessage(
        `Đã thêm ${created.length} ảnh và tự động phân bổ theo 4 mùa Xuân – Hạ – Thu – Đông!`
      );
    } else {
      setStatusMessage(
        "Không thể xử lý tệp ảnh đã chọn. Hãy thử định dạng JPG/PNG."
      );
    }
  }

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    if (e.target.files && e.target.files.length > 0) {
      void processFiles(e.target.files);
      e.target.value = "";
    }
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      void processFiles(e.dataTransfer.files);
    }
  }

  function handleSelectSeasonFilter(nextFilter: SeasonId | "all") {
    setSeasonFilter(nextFilter);
    setVisibleCount(LIST_PAGE_SIZE);
  }

  const filteredMoments = useMemo(
    () =>
      seasonFilter === "all"
        ? moments
        : moments.filter((m) => m.seasonId === seasonFilter),
    [moments, seasonFilter]
  );

  const visibleMoments = useMemo(
    () => filteredMoments.slice(0, visibleCount),
    [filteredMoments, visibleCount]
  );

  const hiddenCount = Math.max(0, filteredMoments.length - visibleCount);

  return (
    <div className="space-y-5">
      {/* Drag & Drop upload area */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        onClick={() => !isProcessing && fileInputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if ((e.key === "Enter" || e.key === " ") && !isProcessing) {
            e.preventDefault();
            fileInputRef.current?.click();
          }
        }}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-6 text-center transition-all sm:p-8 ${
          isDragging
            ? "scale-[1.01] border-[#E63946] bg-[#FFF5F6]"
            : "border-[#231F20]/50 bg-[#FFFBF0] hover:border-[#231F20] hover:bg-[#FFF4DA]/60"
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          onChange={handleFileChange}
          className="hidden"
        />
        <input
          ref={folderInputRef}
          type="file"
          accept="image/*"
          multiple
          onChange={handleFileChange}
          className="hidden"
        />

        <div className="flex h-12 w-12 items-center justify-center rounded-2xl border-2 border-[#231F20] bg-[#FFB703] text-[#231F20] shadow-festive-sm">
          {isProcessing ? (
            <Loader2 className="h-6 w-6 animate-spin" />
          ) : (
            <Upload className="h-6 w-6" />
          )}
        </div>

        <p className="mt-3 font-display text-base font-extrabold text-[#231F20] sm:text-lg">
          {isProcessing
            ? "Đang nén ảnh WebP & đọc ngày chụp..."
            : "Kéo thả ảnh vào đây hoặc chạm để chọn từ máy"}
        </p>

        <p className="mt-1 text-xs text-[#5C534E]">
          Không giới hạn số lượng ảnh • Tự động nén gọn ≤ 250KB (WebP 1080px),
          đọc ngày chụp EXIF &amp; tên tệp để xếp vào Xuân – Hạ – Thu – Đông.
          Hiện có{" "}
          <strong className="text-[#E63946]">{moments.length} khoảnh khắc</strong>.
        </p>

        <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            disabled={isProcessing}
            onClick={(e) => {
              e.stopPropagation();
              fileInputRef.current?.click();
            }}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border-2 border-[#231F20] bg-white px-4 py-2 font-display text-xs font-extrabold text-[#231F20] shadow-festive-sm transition-transform hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Upload className="h-3.5 w-3.5 text-[#E63946]" />
            Chọn từng ảnh
          </button>

          <button
            type="button"
            disabled={isProcessing}
            onClick={(e) => {
              e.stopPropagation();
              folderInputRef.current?.click();
            }}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border-2 border-[#231F20] bg-[#FFB703] px-4 py-2 font-display text-xs font-extrabold text-[#231F20] shadow-festive-sm transition-transform hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <FolderOpen className="h-3.5 w-3.5" />
            Chọn cả thư mục ảnh
          </button>
        </div>
      </div>

      {statusMessage && (
        <p className="rounded-xl border-2 border-[#231F20] bg-[#FFF4DA] px-3.5 py-2 text-xs font-semibold text-[#231F20]">
          {statusMessage}
        </p>
      )}

      {/* Season filter pills */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => handleSelectSeasonFilter("all")}
          className={`cursor-pointer rounded-full border-2 border-[#231F20] px-3.5 py-1 text-xs font-bold transition-colors ${
            seasonFilter === "all"
              ? "bg-[#231F20] text-[#FFFBF0]"
              : "bg-white text-[#231F20] hover:bg-[#FFF4DA]"
          }`}
        >
          Tất cả ({moments.length})
        </button>

        {SEASON_CONFIG.map((cfg) => {
          const count = moments.filter((m) => m.seasonId === cfg.id).length;
          return (
            <button
              key={cfg.id}
              type="button"
              onClick={() => handleSelectSeasonFilter(cfg.id)}
              className={`cursor-pointer rounded-full border-2 border-[#231F20] px-3.5 py-1 text-xs font-bold transition-colors ${
                seasonFilter === cfg.id
                  ? "bg-[#E63946] text-white"
                  : "bg-white text-[#231F20] hover:bg-[#FFF4DA]"
              }`}
            >
              {SEASON_SHORT_LABEL[cfg.id]} ({count})
            </button>
          );
        })}
      </div>

      {/* Moments editor grid */}
      {filteredMoments.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#231F20]/30 bg-white py-10 text-center">
          <ImagePlus className="h-8 w-8 text-[#5C534E]/60" />
          <p className="mt-2 font-display text-sm font-bold text-[#231F20]">
            Chưa có khoảnh khắc nào trong mục này
          </p>
          <p className="mt-0.5 text-xs text-[#5C534E]">
            Hãy tải ảnh từ máy, đồng bộ Locket hoặc dùng nút ảnh mẫu để bắt đầu.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            {visibleMoments.map((moment) => (
              <div
                key={moment.id}
                className="flex flex-col gap-3 rounded-2xl border-2 border-[#231F20] bg-white p-3.5 shadow-festive-sm sm:flex-row"
              >
                {/* Thumbnail */}
                <div className="relative h-44 w-full shrink-0 overflow-hidden rounded-xl border-2 border-[#231F20] bg-[#FFF4DA] sm:h-36 sm:w-36">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={getDisplayImageUrl(moment)}
                    alt={moment.caption || "Khoảnh khắc kỷ niệm"}
                    loading="lazy"
                    onError={(e) => {
                      const target = e.currentTarget;
                      if (
                        target.dataset.fallbackApplied !== "1" &&
                        moment.imageUrl
                      ) {
                        target.dataset.fallbackApplied = "1";
                        target.src = moment.imageUrl;
                      }
                    }}
                    className="h-full w-full object-cover"
                  />
                  {moment.needsUpload && (
                    <span className="absolute bottom-1.5 left-1.5 rounded-md border border-[#231F20] bg-[#FFB703] px-1.5 py-0.5 text-[10px] font-bold text-[#231F20]">
                      Chờ tải lên
                    </span>
                  )}
                </div>

                {/* Fields */}
                <div className="flex min-w-0 flex-1 flex-col gap-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-[#5C534E]">
                      <Calendar className="h-3.5 w-3.5 text-[#E63946]" />
                      {formatVietnameseDate(moment.takenAt)}
                    </span>

                    <button
                      type="button"
                      onClick={() => onRemoveMoment(moment.id)}
                      aria-label="Xóa khoảnh khắc"
                      className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#231F20]/30 px-2 py-1 text-xs font-semibold text-[#E63946] hover:border-[#E63946] hover:bg-[#FFF5F6]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Xóa
                    </button>
                  </div>

                  {/* Season switcher + sender */}
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <select
                      aria-label="Chọn mùa cho ảnh"
                      value={moment.seasonId}
                      onChange={(e) =>
                        onUpdateMoment(moment.id, {
                          seasonId: e.target.value as SeasonId,
                        })
                      }
                      className="rounded-lg border-2 border-[#231F20] bg-[#FFFBF0] px-2.5 py-1.5 text-xs font-bold text-[#231F20] outline-none focus:ring-2 focus:ring-[#FFB703]"
                    >
                      {SEASON_CONFIG.map((cfg) => (
                        <option key={cfg.id} value={cfg.id}>
                          {SEASON_SHORT_LABEL[cfg.id]}
                        </option>
                      ))}
                    </select>

                    <input
                      type="text"
                      maxLength={60}
                      value={moment.sender ?? ""}
                      onChange={(e) =>
                        onUpdateMoment(moment.id, {
                          sender: e.target.value || undefined,
                        })
                      }
                      placeholder="Người chụp / Nhóm (tùy chọn)"
                      className="rounded-lg border-2 border-[#231F20]/40 bg-white px-2.5 py-1.5 text-xs text-[#231F20] outline-none focus:border-[#231F20]"
                    />
                  </div>

                  {/* Caption */}
                  <textarea
                    rows={2}
                    maxLength={240}
                    value={moment.caption}
                    onChange={(e) =>
                      onUpdateMoment(moment.id, { caption: e.target.value })
                    }
                    placeholder="Viết chú thích ngắn cho khoảnh khắc này..."
                    className="w-full resize-none rounded-lg border-2 border-[#231F20]/40 bg-white px-2.5 py-1.5 text-xs leading-relaxed text-[#231F20] outline-none focus:border-[#231F20]"
                  />

                  {/* Trend 2026 Polaroid sticker tag selector */}
                  {enableTrend2026 && (
                    <div className="space-y-1">
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-[#5C534E]">
                        <Tag className="h-3 w-3 text-[#FF6B2B]" />
                        Tem Polaroid Trend 2026
                      </span>
                      <div className="flex flex-wrap gap-1">
                        {POLAROID_TREND_TAGS.map((tag) => {
                          const active = moment.trendTag === tag;
                          return (
                            <button
                              key={tag}
                              type="button"
                              onClick={() =>
                                onUpdateMoment(moment.id, {
                                  trendTag: active ? undefined : tag,
                                })
                              }
                              className={`cursor-pointer rounded-full border px-2 py-0.5 text-[10px] font-bold transition-colors ${
                                active
                                  ? "border-[#231F20] bg-[#FFB703] text-[#231F20]"
                                  : "border-[#231F20]/25 bg-[#FFFBF0] text-[#5C534E] hover:border-[#231F20]"
                              }`}
                            >
                              {tag}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>

          {hiddenCount > 0 && (
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={() =>
                  setVisibleCount((prev) => prev + LIST_PAGE_SIZE)
                }
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border-2 border-[#231F20] bg-[#FFF4DA] px-4 py-2 font-display text-xs font-extrabold text-[#231F20] shadow-festive-sm hover:bg-[#FFB703]"
              >
                <ChevronDown className="h-4 w-4" />
                Xem thêm {Math.min(LIST_PAGE_SIZE, hiddenCount)} ảnh (còn{" "}
                {hiddenCount} khoảnh khắc)
              </button>

              <button
                type="button"
                onClick={() => setVisibleCount(filteredMoments.length)}
                className="cursor-pointer rounded-xl border-2 border-[#231F20]/40 bg-white px-4 py-2 text-xs font-bold text-[#5C534E] hover:border-[#231F20] hover:text-[#231F20]"
              >
                Xem tất cả ({filteredMoments.length})
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
