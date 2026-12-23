"use client";

import { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CloudUpload,
  Edit3,
  ExternalLink,
  Loader2,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import {
  createClient,
  isSupabaseBrowserConfigured,
} from "@/lib/supabase/client";
import { useInAppBrowser } from "@/components/pwa/InAppBrowserGuard";

function sanitizeNextPath(rawNext: string | null): string {
  if (rawNext && rawNext.startsWith("/") && !rawNext.startsWith("//")) {
    return rawNext;
  }
  return "/create";
}

function GoogleIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-5 w-5 shrink-0"
      aria-hidden="true"
    >
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47a5.53 5.53 0 0 1-2.4 3.63v3.01h3.88c2.27-2.09 3.54-5.17 3.54-8.88Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.94-2.91l-3.88-3.01c-1.07.72-2.44 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.11A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.28A7.22 7.22 0 0 1 4.9 12c0-.79.14-1.56.38-2.28V6.61H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.39l4-3.11Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.77c1.76 0 3.34.61 4.59 1.79l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.61l4 3.11c.95-2.84 3.6-4.95 6.72-4.95Z"
      />
    </svg>
  );
}

function LoginContent() {
  const searchParams = useSearchParams();
  const { isInApp, appName, openGuardModal } = useInAppBrowser();
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const supabaseConfigured = isSupabaseBrowserConfigured();
  const nextPath = useMemo(
    () => sanitizeNextPath(searchParams.get("next")),
    [searchParams]
  );
  const queryError = searchParams.get("error");

  const resolvedError =
    errorMessage ??
    (queryError === "auth_callback_failed"
      ? "Không thể hoàn tất đăng nhập Google. Vui lòng thử lại trên Chrome hoặc Safari nhé!"
      : queryError === "not_configured"
        ? "Supabase chưa được cấu hình trong môi trường này."
        : null);

  async function handleGoogleLogin() {
    setErrorMessage(null);

    if (isInApp) {
      openGuardModal(
        "Google chặn đăng nhập trực tiếp bên trong Zalo/Messenger."
      );
      return;
    }

    const supabase = createClient();
    if (!supabase) {
      setErrorMessage(
        "Chưa cấu hình NEXT_PUBLIC_SUPABASE_URL và NEXT_PUBLIC_SUPABASE_ANON_KEY. Bạn vẫn có thể mở Studio ở chế độ bản nháp cục bộ."
      );
      return;
    }

    setIsLoading(true);
    try {
      const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(
        nextPath
      )}`;
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo,
          queryParams: {
            prompt: "select_account",
          },
        },
      });

      if (error) {
        setErrorMessage(
          `Đăng nhập Google không thành công: ${error.message}`
        );
        setIsLoading(false);
      }
    } catch {
      setErrorMessage(
        "Có lỗi kết nối khi chuyển sang trang đăng nhập Google. Vui lòng thử lại."
      );
      setIsLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#FFFBF0] text-[#231F20] relative overflow-hidden">
      {/* Subtle festive warm sunburst backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 opacity-60"
        style={{
          backgroundImage:
            "radial-gradient(circle at 12% 14%, rgba(255, 183, 3, 0.24), transparent 36%), radial-gradient(circle at 88% 18%, rgba(230, 57, 70, 0.14), transparent 34%), radial-gradient(circle at 50% 95%, rgba(27, 153, 139, 0.12), transparent 40%)",
        }}
      />

      <div className="relative mx-auto flex min-h-screen max-w-2xl flex-col justify-between px-4 py-8 sm:px-6 sm:py-12">
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-full border-2 border-[#231F20] bg-[#FFF4DA] px-4 py-1.5 text-sm font-semibold text-[#231F20] shadow-festive-sm transition-transform hover:-translate-y-0.5 active:translate-y-0"
          >
            <ArrowLeft className="h-4 w-4" />
            Xem chuyến xe mẫu
          </Link>

          <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#231F20] bg-[#FFB703]/30 px-3 py-1 text-xs font-bold tracking-wide text-[#231F20]">
            <Sparkles className="h-3.5 w-3.5 text-[#E63946]" />
            Đinh Mùi 2027
          </span>
        </div>

        <section className="my-8 rounded-3xl border-2 border-[#231F20] bg-white p-6 shadow-festive sm:p-10">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border-2 border-[#231F20] bg-[#FFF4DA] px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-[#E63946]">
            Chợ Hoa Nắng Sớm • Creator Studio
          </div>

          <h1 className="font-display text-3xl font-extrabold leading-tight text-[#231F20] sm:text-4xl">
            Đăng nhập để chở chuyến xe Tết của riêng bạn
          </h1>

          <p className="mt-3 text-sm leading-relaxed text-[#5C534E] sm:text-base">
            Chỉ cần một chạm với tài khoản Google để tạo link Recap Bính Ngọ
            2026 &amp; thiệp đếm ngược Giao thừa Đinh Mùi 2027 gửi tặng bạn bè,
            người thân.
          </p>

          {/* 3 clear reasons why Google sign-in is used */}
          <div className="mt-6 grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border-2 border-[#231F20] bg-[#FFFBF0] p-3.5">
              <CloudUpload className="h-5 w-5 text-[#E63946]" />
              <h2 className="mt-2 font-display text-base font-bold">
                Lưu ảnh an toàn
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#5C534E]">
                Tự động nén ảnh WebP gọn nhẹ và lưu trữ riêng cho từng chuyến
                xe kỷ niệm.
              </p>
            </div>

            <div className="rounded-2xl border-2 border-[#231F20] bg-[#FFFBF0] p-3.5">
              <ShieldCheck className="h-5 w-5 text-[#1B998B]" />
              <h2 className="mt-2 font-display text-base font-bold">
                Chống spam link
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#5C534E]">
                Mỗi tài khoản tạo tối đa 2 bản Recap với đường dẫn riêng{" "}
                <span className="font-mono font-semibold">/r/ten-ban</span>.
              </p>
            </div>

            <div className="rounded-2xl border-2 border-[#231F20] bg-[#FFFBF0] p-3.5">
              <Edit3 className="h-5 w-5 text-[#FF6B2B]" />
              <h2 className="mt-2 font-display text-base font-bold">
                Sửa bất cứ lúc nào
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#5C534E]">
                Quay lại thêm ảnh 29 Tết, đổi lời chúc hoặc đổi khung thiệp mọi
                lúc trước Giao thừa.
              </p>
            </div>
          </div>

          {!supabaseConfigured && (
            <div className="mt-6 rounded-2xl border-2 border-[#231F20] bg-[#FFF4DA] p-4 text-sm">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#FF6B2B]" />
                <div>
                  <p className="font-bold text-[#231F20]">
                    Chế độ phát triển cục bộ (chưa cấu hình Supabase)
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[#5C534E]">
                    Hãy điền{" "}
                    <code className="rounded bg-white px-1 py-0.5 font-mono text-[11px]">
                      NEXT_PUBLIC_SUPABASE_URL
                    </code>{" "}
                    và{" "}
                    <code className="rounded bg-white px-1 py-0.5 font-mono text-[11px]">
                      NEXT_PUBLIC_SUPABASE_ANON_KEY
                    </code>{" "}
                    vào <code className="font-mono">.env.local</code> để bật
                    đăng nhập Google. Bạn vẫn có thể vào Studio để thử soạn và
                    xem trước ngay!
                  </p>
                  <Link
                    href="/create"
                    className="mt-3 inline-flex items-center gap-1.5 rounded-xl border-2 border-[#231F20] bg-[#FFB703] px-4 py-2 text-xs font-bold text-[#231F20] shadow-festive-sm transition-transform hover:-translate-y-0.5"
                  >
                    Mở Studio chế độ bản nháp
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            </div>
          )}

          {resolvedError && (
            <div
              role="alert"
              className="mt-6 flex items-start gap-2.5 rounded-2xl border-2 border-[#E63946] bg-[#FFF5F6] p-4 text-sm text-[#9B1C26]"
            >
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#E63946]" />
              <p className="font-medium leading-relaxed">{resolvedError}</p>
            </div>
          )}

          {/* Single primary Google CTA */}
          <div className="mt-7">
            <button
              type="button"
              onClick={handleGoogleLogin}
              disabled={isLoading || (!supabaseConfigured && !isInApp)}
              className="flex w-full cursor-pointer items-center justify-center gap-3 rounded-2xl border-2 border-[#231F20] bg-[#E63946] px-6 py-4 font-display text-lg font-extrabold text-white shadow-festive transition-all hover:-translate-y-0.5 hover:bg-[#D62839] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isLoading ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <span className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-[#231F20] bg-white">
                  <GoogleIcon />
                </span>
              )}
              <span>
                {isLoading ? "Đang chuyển tới Google..." : "Tiếp tục với Google"}
              </span>
            </button>
          </div>

          {/* Zalo / Messenger In-App Browser warning notice */}
          <div className="mt-5 rounded-2xl border-2 border-dashed border-[#231F20]/40 bg-[#FFFBF0] p-4">
            <div className="flex items-start gap-3">
              <ExternalLink className="mt-0.5 h-5 w-5 shrink-0 text-[#1D4E89]" />
              <div className="text-xs leading-relaxed text-[#5C534E]">
                <p className="font-bold text-[#231F20]">
                  Mở từ Zalo, Messenger, Facebook hay TikTok?
                </p>
                <p className="mt-1">
                  Google chặn đăng nhập trực tiếp bên trong trình duyệt nhúng
                  (In-App Browser). Nếu bấm đăng nhập không được, hãy chạm dấu{" "}
                  <strong className="text-[#231F20]">⋮</strong> hoặc{" "}
                  <strong className="text-[#231F20]">⋯</strong> ở góc trên bên
                  phải rồi chọn{" "}
                  <strong className="text-[#1D4E89]">
                    Mở bằng Chrome / Safari
                  </strong>
                  .
                </p>
                {isInApp && (
                  <button
                    type="button"
                    onClick={() =>
                      openGuardModal(
                        `Google chặn đăng nhập trực tiếp bên trong ${
                          appName || "Zalo/Messenger"
                        }.`
                      )
                    }
                    className="mt-2.5 inline-flex cursor-pointer items-center gap-1.5 rounded-lg border-2 border-[#231F20] bg-[#FFB703] px-3 py-1.5 font-bold text-[#231F20] shadow-festive-sm"
                  >
                    Hướng dẫn mở bằng trình duyệt ngoài
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </section>

        <footer className="text-center text-xs text-[#5C534E]">
          Bon Bon Chở Tết • Dữ liệu bản Recap được lưu tối đa 45 ngày và bạn có
          thể xóa bất kỳ lúc nào.
        </footer>
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-[#FFFBF0] p-6">
          <div className="flex items-center gap-3 rounded-2xl border-2 border-[#231F20] bg-white px-6 py-4 shadow-festive">
            <Loader2 className="h-5 w-5 animate-spin text-[#E63946]" />
            <span className="font-display font-bold text-[#231F20]">
              Đang mở cổng Chợ Hoa...
            </span>
          </div>
        </main>
      }
    >
      <LoginContent />
    </Suspense>
  );
}
