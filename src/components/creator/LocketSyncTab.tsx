"use client";

import { useMemo, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckSquare,
  ChevronDown,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Mail,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Square,
} from "lucide-react";
import {
  formatVietnameseDate,
  getSeasonByDate,
  getSeasonConfig,
} from "@/lib/lunar-seasons";
import type { LocketFetchScope } from "@/lib/locket-client";
import type { Moment } from "@/types/recap";

interface LocketSyncTabProps {
  existingIds: string[];
  onAddMoments: (moments: Moment[]) => void;
  onSwitchToLocalUpload: () => void;
}

interface LocketApiResponse {
  moments?: Moment[];
  totalFetched?: number;
  error?: string;
  code?: string;
  fallbackRecommended?: boolean;
  remaining?: number;
}

type LocketAuthMode = "token" | "credentials";

const GRID_PAGE_SIZE = 40;

function getPreviewUrl(rawUrl: string): string {
  if (rawUrl.startsWith("https://")) {
    return `/api/locket/proxy-image?url=${encodeURIComponent(rawUrl)}`;
  }
  return rawUrl;
}

export function LocketSyncTab({
  existingIds,
  onAddMoments,
  onSwitchToLocalUpload,
}: LocketSyncTabProps) {
  const [authMode, setAuthMode] = useState<LocketAuthMode>("token");
  const [idToken, setIdToken] = useState("");
  const [showToken, setShowToken] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [scope, setScope] = useState<LocketFetchScope>("all");
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [fetchedMoments, setFetchedMoments] = useState<Moment[]>([]);
  const [fetchedScope, setFetchedScope] = useState<LocketFetchScope>("all");
  const [hasSearched, setHasSearched] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [visibleCount, setVisibleCount] = useState<number>(GRID_PAGE_SIZE);
  const [remainingQuota, setRemainingQuota] = useState<number | null>(null);

  const existingSet = useMemo(() => new Set(existingIds), [existingIds]);

  const newMoments = useMemo(
    () => fetchedMoments.filter((m) => !existingSet.has(m.id)),
    [fetchedMoments, existingSet]
  );

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const allNewSelected =
    newMoments.length > 0 && selectedIds.length === newMoments.length;

  const visibleMoments = useMemo(
    () => fetchedMoments.slice(0, visibleCount),
    [fetchedMoments, visibleCount]
  );

  const hiddenCount = Math.max(0, fetchedMoments.length - visibleCount);

  async function handleFetchLocket(e: FormEvent) {
    e.preventDefault();
    setErrorMessage(null);
    setErrorCode(null);

    if (authMode === "token") {
      if (idToken.trim().length < 20) {
        setErrorMessage(
          "Vui lòng dán đầy đủ chuỗi Locket idToken (ít nhất 20 ký tự)."
        );
        return;
      }
    } else if (!email.trim() || !password) {
      setErrorMessage("Vui lòng nhập đầy đủ email và mật khẩu tài khoản Locket.");
      return;
    }

    setIsLoading(true);
    try {
      const requestBody =
        authMode === "token"
          ? { mode: "token" as const, idToken: idToken.trim(), scope }
          : {
              mode: "credentials" as const,
              email: email.trim(),
              password,
              scope,
            };

      const response = await fetch("/api/locket/sync", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(requestBody),
      });

      const payload = (await response.json().catch(() => ({}))) as LocketApiResponse;

      if (!response.ok) {
        setErrorCode(payload.code ?? null);
        setErrorMessage(
          payload.error ||
            "Không thể đồng bộ ảnh từ Locket lúc này. Hãy dùng tính năng Tải ảnh từ máy nhé!"
        );
        return;
      }

      const items = Array.isArray(payload.moments) ? payload.moments : [];
      setFetchedMoments(items);
      setFetchedScope(scope);
      setHasSearched(true);
      setSelectedIds([]);
      setVisibleCount(GRID_PAGE_SIZE);
      if (typeof payload.remaining === "number") {
        setRemainingQuota(payload.remaining);
      }
    } catch {
      setErrorMessage(
        "Kết nối tới máy chủ bị gián đoạn. Bạn có thể chuyển sang tab Tải ảnh từ máy để thêm ảnh ngay!"
      );
    } finally {
      // Discard secret credentials/tokens from client memory immediately after the single request
      setPassword("");
      setIdToken("");
      setIsLoading(false);
    }
  }

  function toggleSelect(id: string) {
    if (existingSet.has(id)) return;

    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  function handleToggleSelectAll() {
    if (allNewSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(newMoments.map((m) => m.id));
    }
  }

  function handleAddSelected() {
    if (selectedIds.length === 0) return;
    const chosen = fetchedMoments.filter(
      (m) => selectedSet.has(m.id) && !existingSet.has(m.id)
    );
    if (chosen.length === 0) return;
    onAddMoments(chosen);
    setSelectedIds([]);
  }

  function handleAddAllNew() {
    if (newMoments.length === 0) return;
    onAddMoments(newMoments);
    setSelectedIds([]);
  }

  return (
    <div className="space-y-5">
      {/* Security pledge banner */}
      <div className="rounded-2xl border-2 border-[#231F20] bg-[#E8F8F5] p-4 shadow-festive-sm">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-[#231F20] bg-[#1B998B] text-white">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <p className="font-display text-base font-extrabold text-[#231F20]">
              Token &amp; mật khẩu chỉ dùng 1 lần để lấy ảnh, không lưu vào máy chủ
            </p>
            <p className="mt-1 text-xs leading-relaxed text-[#231F20]/80">
              Hệ thống chỉ giữ thông tin xác thực trong RAM trong đúng 1 lượt
              gọi lấy toàn bộ ảnh Locket rồi hủy ngay lập tức — tuyệt đối không
              ghi log, không lưu cookie hay cơ sở dữ liệu.
            </p>
          </div>
        </div>
      </div>

      {/* Locket auth mode, credentials & scope form */}
      <form
        onSubmit={handleFetchLocket}
        autoComplete="off"
        className="space-y-4 rounded-2xl border-2 border-[#231F20] bg-[#FFFBF0] p-4 sm:p-5"
      >
        {/* 2-button Auth Mode switch */}
        <div>
          <p className="mb-2 text-xs font-bold uppercase tracking-wide text-[#5C534E]">
            Cách kết nối Locket
          </p>
          <div className="grid gap-2.5 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => {
                setAuthMode("token");
                setErrorMessage(null);
                setErrorCode(null);
              }}
              className={`flex cursor-pointer items-start gap-2.5 rounded-xl border-2 border-[#231F20] px-4 py-3 text-left transition-all ${
                authMode === "token"
                  ? "bg-[#E63946] text-white shadow-festive-sm"
                  : "bg-white text-[#231F20] hover:bg-[#FFF4DA]"
              }`}
            >
              <Smartphone className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <span className="block font-display text-sm font-extrabold">
                  Dán Token Locket (Hỗ trợ SĐT)
                </span>
                <span
                  className={`block text-[11px] ${
                    authMode === "token" ? "text-white/90" : "text-[#5C534E]"
                  }`}
                >
                  Dùng cho cả tài khoản SĐT &amp; Email • Không cần cấu hình API key
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setAuthMode("credentials");
                setErrorMessage(null);
                setErrorCode(null);
              }}
              className={`flex cursor-pointer items-start gap-2.5 rounded-xl border-2 border-[#231F20] px-4 py-3 text-left transition-all ${
                authMode === "credentials"
                  ? "bg-[#E63946] text-white shadow-festive-sm"
                  : "bg-white text-[#231F20] hover:bg-[#FFF4DA]"
              }`}
            >
              <Mail className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <span className="block font-display text-sm font-extrabold">
                  Email &amp; Mật khẩu
                </span>
                <span
                  className={`block text-[11px] ${
                    authMode === "credentials"
                      ? "text-white/90"
                      : "text-[#5C534E]"
                  }`}
                >
                  Cần Email đã liên kết Locket +{" "}
                  <code className="font-mono text-[10px]">
                    LOCKET_FIREBASE_API_KEY
                  </code>
                </span>
              </div>
            </button>
          </div>
        </div>

        {/* Auth inputs based on selected mode */}
        {authMode === "token" ? (
          <div>
            <label
              htmlFor="locket-id-token"
              className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[#5C534E]"
            >
              Chuỗi Locket idToken (dán trực tiếp, có hoặc không có Bearer)
            </label>
            <div className="relative">
              <input
                id="locket-id-token"
                type={showToken ? "text" : "password"}
                autoComplete="off"
                spellCheck={false}
                value={idToken}
                onChange={(e) => setIdToken(e.target.value)}
                placeholder="eyJhbGciOiJSUzI1NiIsImtpZCI6..."
                className="w-full rounded-xl border-2 border-[#231F20] bg-white py-2.5 pl-3.5 pr-11 font-mono text-xs font-medium text-[#231F20] outline-none focus:ring-2 focus:ring-[#FFB703]"
                required
              />
              <button
                type="button"
                onClick={() => setShowToken((prev) => !prev)}
                aria-label={showToken ? "Ẩn token" : "Hiện token"}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer rounded-lg p-1.5 text-[#5C534E] hover:bg-[#FFF4DA]"
              >
                {showToken ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-[#5C534E]">
              Hỗ trợ cả tài khoản đăng ký bằng <strong>Số điện thoại</strong>{" "}
              lẫn Email. Chuỗi <code className="font-mono">idToken</code> chỉ
              được dùng 1 lần trong RAM rồi xóa ngay sau khi tải danh sách ảnh.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="locket-email"
                  className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[#5C534E]"
                >
                  Email đăng nhập Locket
                </label>
                <input
                  id="locket-email"
                  type="email"
                  autoComplete="off"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="ban@example.com"
                  className="w-full rounded-xl border-2 border-[#231F20] bg-white px-3.5 py-2.5 text-sm font-medium text-[#231F20] outline-none focus:ring-2 focus:ring-[#FFB703]"
                  required
                />
              </div>

              <div>
                <label
                  htmlFor="locket-password"
                  className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[#5C534E]"
                >
                  Mật khẩu Locket
                </label>
                <div className="relative">
                  <input
                    id="locket-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Nhập mật khẩu dùng 1 lần"
                    className="w-full rounded-xl border-2 border-[#231F20] bg-white py-2.5 pl-3.5 pr-11 text-sm font-medium text-[#231F20] outline-none focus:ring-2 focus:ring-[#FFB703]"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer rounded-lg p-1.5 text-[#5C534E] hover:bg-[#FFF4DA]"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>
            </div>
            <p className="text-[11px] text-[#5C534E]">
              Lưu ý: Chế độ này yêu cầu tài khoản Locket đã liên kết Email và
              máy chủ đã điền{" "}
              <code className="rounded bg-white px-1 py-0.5 font-mono text-[10px]">
                LOCKET_FIREBASE_API_KEY
              </code>{" "}
              trong <code className="font-mono text-[10px]">.env.local</code>.
            </p>
          </div>
        )}

        {/* Scope toggle */}
        <div>
          <p className="mb-2 text-xs font-bold uppercase tracking-wide text-[#5C534E]">
            Phạm vi lấy ảnh từ Locket
          </p>
          <div className="grid gap-2.5 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setScope("all")}
              className={`cursor-pointer rounded-xl border-2 border-[#231F20] px-4 py-2.5 text-left transition-all ${
                scope === "all"
                  ? "bg-[#FFB703] text-[#231F20] shadow-festive-sm"
                  : "bg-white text-[#231F20] hover:bg-[#FFF4DA]"
              }`}
            >
              <span className="block font-display text-sm font-extrabold">
                Tất cả ảnh trong Locket
              </span>
              <span className="block text-[11px] text-[#231F20]/80">
                Lấy toàn bộ lịch sử ảnh không giới hạn, tự chia đều 4 mùa
              </span>
            </button>

            <button
              type="button"
              onClick={() => setScope("2026")}
              className={`cursor-pointer rounded-xl border-2 border-[#231F20] px-4 py-2.5 text-left transition-all ${
                scope === "2026"
                  ? "bg-[#FFB703] text-[#231F20] shadow-festive-sm"
                  : "bg-white text-[#231F20] hover:bg-[#FFF4DA]"
              }`}
            >
              <span className="block font-display text-sm font-extrabold">
                Chỉ năm Bính Ngọ 2026
              </span>
              <span className="block text-[11px] text-[#231F20]/80">
                Lọc ảnh từ 17/02/2026 đến 05/02/2027 (Âm lịch)
              </span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-[#5C534E]">
            Giới hạn 5 lượt lấy ảnh / 15 phút • Không giới hạn số lượng ảnh.
            {remainingQuota !== null && (
              <span className="ml-1 font-semibold text-[#1B998B]">
                (Còn {remainingQuota} lượt)
              </span>
            )}
          </p>

          <button
            type="submit"
            disabled={isLoading}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl border-2 border-[#231F20] bg-[#FFB703] px-5 py-2.5 font-display text-sm font-extrabold text-[#231F20] shadow-festive-sm transition-transform hover:-translate-y-0.5 active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <KeyRound className="h-4 w-4" />
            )}
            <span>
              {isLoading
                ? "Đang lấy toàn bộ ảnh Locket..."
                : scope === "all"
                  ? "Lấy tất cả ảnh Locket"
                  : "Lấy ảnh Locket 2026"}
            </span>
          </button>
        </div>
      </form>

      {/* Error alert with quick fallback actions */}
      {errorMessage && (
        <div
          role="alert"
          className="rounded-2xl border-2 border-[#E63946] bg-[#FFF5F6] p-4"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#E63946]" />
            <div className="flex-1">
              <p className="text-sm font-bold text-[#9B1C26]">{errorMessage}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {authMode === "credentials" && errorCode === "CONFIG_MISSING" && (
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode("token");
                      setErrorMessage(null);
                      setErrorCode(null);
                    }}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border-2 border-[#231F20] bg-[#FFB703] px-4 py-2 text-xs font-extrabold text-[#231F20] shadow-festive-sm transition-transform hover:-translate-y-0.5"
                  >
                    <Smartphone className="h-3.5 w-3.5" />
                    Chuyển sang Dán Token Locket
                  </button>
                )}

                <button
                  type="button"
                  onClick={onSwitchToLocalUpload}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border-2 border-[#231F20] bg-white px-4 py-2 text-xs font-bold text-[#231F20] shadow-festive-sm transition-transform hover:-translate-y-0.5"
                >
                  Chuyển sang Tải ảnh từ máy
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Empty state */}
      {hasSearched && fetchedMoments.length === 0 && !errorMessage && (
        <div className="rounded-2xl border-2 border-dashed border-[#231F20]/40 bg-[#FFFBF0] p-6 text-center">
          <p className="font-display text-base font-bold text-[#231F20]">
            {fetchedScope === "2026"
              ? "Chưa tìm thấy ảnh Locket nào trong năm Bính Ngọ 2026"
              : "Không tìm thấy ảnh nào trong tài khoản Locket này"}
          </p>
          <p className="mt-1 text-xs text-[#5C534E]">
            {fetchedScope === "2026"
              ? "Thử chuyển sang chế độ 'Tất cả ảnh trong Locket' ở trên hoặc tải ảnh trực tiếp từ máy nhé!"
              : "Bạn có thể tải ảnh trực tiếp từ thư viện máy để thêm khoảnh khắc vào chuyến xe!"}
          </p>
          <button
            type="button"
            onClick={onSwitchToLocalUpload}
            className="mt-3 inline-flex cursor-pointer items-center gap-1.5 rounded-xl border-2 border-[#231F20] bg-[#FFB703] px-4 py-2 text-xs font-bold text-[#231F20] shadow-festive-sm"
          >
            Tải ảnh từ máy ngay
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Results toolbar & paginated grid */}
      {fetchedMoments.length > 0 && (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 rounded-2xl border-2 border-[#231F20] bg-[#FFF4DA] p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="text-xs sm:text-sm">
              <p className="font-display text-base font-extrabold text-[#231F20]">
                Tìm thấy {fetchedMoments.length} ảnh trong Locket
              </p>
              <p className="mt-0.5 text-xs text-[#5C534E]">
                Có <strong>{newMoments.length}</strong> ảnh chưa có trong Recap
                {selectedIds.length > 0 && (
                  <>
                    {" "}
                    • Đang chọn{" "}
                    <strong className="text-[#E63946]">
                      {selectedIds.length}
                    </strong>{" "}
                    ảnh
                  </>
                )}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {newMoments.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={handleToggleSelectAll}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border-2 border-[#231F20] bg-white px-3 py-2 text-xs font-bold text-[#231F20] hover:bg-[#FFFBF0]"
                  >
                    {allNewSelected ? (
                      <>
                        <Square className="h-3.5 w-3.5" />
                        Bỏ chọn tất cả
                      </>
                    ) : (
                      <>
                        <CheckSquare className="h-3.5 w-3.5 text-[#1B998B]" />
                        Chọn tất cả ({newMoments.length} ảnh)
                      </>
                    )}
                  </button>

                  {selectedIds.length > 0 && (
                    <button
                      type="button"
                      onClick={handleAddSelected}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border-2 border-[#231F20] bg-[#FFB703] px-3.5 py-2 text-xs font-extrabold text-[#231F20] shadow-festive-sm"
                    >
                      Thêm {selectedIds.length} ảnh đã chọn
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleAddAllNew}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border-2 border-[#231F20] bg-[#E63946] px-4 py-2 text-xs font-extrabold text-white shadow-festive-sm transition-transform hover:-translate-y-0.5"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Thêm toàn bộ {newMoments.length} ảnh mới vào Recap
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
            {visibleMoments.map((moment) => {
              const alreadyAdded = existingSet.has(moment.id);
              const isSelected = selectedSet.has(moment.id);
              const season = getSeasonConfig(getSeasonByDate(moment.takenAt));

              return (
                <button
                  key={moment.id}
                  type="button"
                  disabled={alreadyAdded}
                  onClick={() => toggleSelect(moment.id)}
                  className={`group relative overflow-hidden rounded-2xl border-2 text-left transition-all ${
                    alreadyAdded
                      ? "cursor-default border-[#1B998B] bg-[#E8F8F5] opacity-75"
                      : isSelected
                        ? "cursor-pointer border-[#E63946] bg-[#FFF5F6] ring-2 ring-[#E63946]"
                        : "cursor-pointer border-[#231F20] bg-white hover:-translate-y-0.5"
                  }`}
                >
                  <div className="relative aspect-square w-full overflow-hidden bg-[#FFF4DA]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={getPreviewUrl(moment.imageUrl)}
                      alt={moment.caption || "Khoảnh khắc Locket"}
                      loading="lazy"
                      onError={(e) => {
                        const target = e.currentTarget;
                        if (target.dataset.fallbackApplied !== "1") {
                          target.dataset.fallbackApplied = "1";
                          target.src = moment.imageUrl;
                        }
                      }}
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />

                    <span className="absolute left-2 top-2 rounded-full border border-[#231F20] bg-[#FFFBF0]/95 px-2 py-0.5 text-[10px] font-bold text-[#231F20]">
                      {season.roman}
                    </span>

                    <span
                      className={`absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full border-2 border-[#231F20] ${
                        alreadyAdded
                          ? "bg-[#1B998B] text-white"
                          : isSelected
                            ? "bg-[#E63946] text-white"
                            : "bg-white/90 text-transparent"
                      }`}
                    >
                      <Check className="h-3.5 w-3.5" />
                    </span>
                  </div>

                  <div className="p-2.5">
                    <p className="font-mono text-[10px] font-semibold text-[#5C534E]">
                      {formatVietnameseDate(moment.takenAt)}
                    </p>
                    <p className="mt-0.5 line-clamp-2 text-xs font-medium text-[#231F20]">
                      {moment.caption ||
                        (alreadyAdded
                          ? "Đã thêm vào chuyến xe"
                          : "Không có chú thích")}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          {hiddenCount > 0 && (
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={() =>
                  setVisibleCount((prev) => prev + GRID_PAGE_SIZE)
                }
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border-2 border-[#231F20] bg-[#FFF4DA] px-4 py-2 font-display text-xs font-extrabold text-[#231F20] shadow-festive-sm hover:bg-[#FFB703]"
              >
                <ChevronDown className="h-4 w-4" />
                Hiển thị thêm {Math.min(GRID_PAGE_SIZE, hiddenCount)} ảnh (còn{" "}
                {hiddenCount} ảnh)
              </button>

              <button
                type="button"
                onClick={() => setVisibleCount(fetchedMoments.length)}
                className="cursor-pointer rounded-xl border-2 border-[#231F20]/40 bg-white px-4 py-2 text-xs font-bold text-[#5C534E] hover:border-[#231F20] hover:text-[#231F20]"
              >
                Hiển thị tất cả ({fetchedMoments.length})
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
