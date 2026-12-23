"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  Check,
  Compass,
  Copy,
  ExternalLink,
  Share,
  ShieldAlert,
  X,
} from "lucide-react";

export interface InAppBrowserDetection {
  isInApp: boolean;
  appName: string | null;
  isIOS: boolean;
  isAndroid: boolean;
}

export interface InAppBrowserContextValue extends InAppBrowserDetection {
  openGuardModal: (reason?: string) => void;
  closeGuardModal: () => void;
}

export function detectInAppBrowser(ua: string): InAppBrowserDetection {
  const safeUa = ua || "";
  const isIOS = /iPhone|iPad|iPod/i.test(safeUa);
  const isAndroid = /Android/i.test(safeUa);

  let appName: string | null = null;

  if (/Zalo/i.test(safeUa)) {
    appName = "Zalo";
  } else if (/Messenger/i.test(safeUa)) {
    appName = "Messenger";
  } else if (/Instagram/i.test(safeUa)) {
    appName = "Instagram";
  } else if (/TikTok|BytedanceWebview/i.test(safeUa)) {
    appName = "TikTok";
  } else if (/(?:^|[\s/;(])Line(?:[\s/;)]|$)/i.test(safeUa)) {
    appName = "LINE";
  } else if (/FBAN|FBAV/i.test(safeUa)) {
    appName = "Facebook";
  }

  return {
    isInApp: appName !== null,
    appName,
    isIOS,
    isAndroid,
  };
}

const DEFAULT_DETECTION: InAppBrowserDetection = {
  isInApp: false,
  appName: null,
  isIOS: false,
  isAndroid: false,
};

const InAppBrowserContext = createContext<InAppBrowserContextValue>({
  ...DEFAULT_DETECTION,
  openGuardModal: () => {},
  closeGuardModal: () => {},
});

export function InAppBrowserProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [detection, setDetection] =
    useState<InAppBrowserDetection>(DEFAULT_DETECTION);
  const [isOpen, setIsOpen] = useState(false);
  const [reason, setReason] = useState<string | null>(null);
  const [currentUrl, setCurrentUrl] = useState("");
  const [chromeIntentUrl, setChromeIntentUrl] = useState("");
  const [copied, setCopied] = useState(false);

  // Hydration-safe: only read navigator.userAgent and window.location on client mount
  useEffect(() => {
    const detected = detectInAppBrowser(navigator.userAgent);
    setDetection(detected);

    const { href, host, pathname, search } = window.location;
    setCurrentUrl(href);
    setChromeIntentUrl(
      `intent://${host}${pathname}${search}#Intent;scheme=https;package=com.android.chrome;end`
    );
  }, []);

  const openGuardModal = useCallback((customReason?: string) => {
    setReason(customReason ?? null);
    setCopied(false);
    setIsOpen(true);
    if (typeof window !== "undefined") {
      const { href, host, pathname, search } = window.location;
      setCurrentUrl(href);
      setChromeIntentUrl(
        `intent://${host}${pathname}${search}#Intent;scheme=https;package=com.android.chrome;end`
      );
    }
  }, []);

  const closeGuardModal = useCallback(() => {
    setIsOpen(false);
    setCopied(false);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closeGuardModal();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, closeGuardModal]);

  const handleCopyLink = useCallback(async () => {
    const urlToCopy =
      currentUrl || (typeof window !== "undefined" ? window.location.href : "");
    if (!urlToCopy) return;

    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(urlToCopy);
        setCopied(true);
        return;
      }
    } catch {
      // Fallback below for restricted in-app WebViews
    }

    try {
      const textarea = document.createElement("textarea");
      textarea.value = urlToCopy;
      textarea.setAttribute("readonly", "");
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
      setCopied(true);
    } catch {
      // Ignore if clipboard is completely blocked
    }
  }, [currentUrl]);

  const contextValue = useMemo<InAppBrowserContextValue>(
    () => ({
      ...detection,
      openGuardModal,
      closeGuardModal,
    }),
    [detection, openGuardModal, closeGuardModal]
  );

  const appLabel = detection.appName ?? "ứng dụng";

  return (
    <InAppBrowserContext.Provider value={contextValue}>
      {children}

      {isOpen && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-[#231F20]/70 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="inapp-guard-title"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              closeGuardModal();
            }
          }}
        >
          <div className="relative w-full max-w-md rounded-2xl border-2 border-[#231F20] bg-[#FFFBF0] p-6 text-[#231F20] shadow-festive">
            <button
              type="button"
              onClick={closeGuardModal}
              aria-label="Đóng thông báo"
              className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full border-2 border-[#231F20] bg-[#FFF4DA] text-[#231F20] transition-transform hover:scale-105 active:scale-95"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="mb-4 inline-flex items-center gap-2 rounded-full border-2 border-[#231F20] bg-[#FFB703] px-3 py-1 text-xs font-bold uppercase tracking-wide text-[#231F20]">
              <ShieldAlert className="h-4 w-4" />
              Mở bằng trình duyệt ngoài
            </div>

            <h2
              id="inapp-guard-title"
              className="font-display text-2xl font-extrabold leading-tight text-[#231F20]"
            >
              Mở trên {detection.isIOS ? "Safari" : "Chrome"} để dùng trọn vẹn!
            </h2>

            <p className="mt-2 text-sm leading-relaxed text-[#5C534E]">
              {reason ||
                `Trình duyệt tích hợp trong ${appLabel} (Zalo/Messenger/TikTok) thường chặn đăng nhập Google và không hỗ trợ hẹn chuông thông báo Giao thừa 00:00.`}
            </p>

            {detection.isAndroid ? (
              <div className="mt-5 space-y-3">
                <a
                  href={chromeIntentUrl || "#"}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-[#231F20] bg-[#E63946] px-4 py-3 text-sm font-bold text-[#FFFBF0] shadow-festive-sm transition-transform hover:-translate-y-0.5 active:translate-y-0"
                >
                  <ExternalLink className="h-4 w-4" />
                  Mở ngay bằng Chrome
                </a>

                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-[#231F20] bg-[#FFF4DA] px-4 py-3 text-sm font-bold text-[#231F20] shadow-festive-sm transition-transform hover:-translate-y-0.5 active:translate-y-0"
                >
                  {copied ? (
                    <>
                      <Check className="h-4 w-4 text-[#1B998B]" />
                      Đã sao chép đường dẫn!
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4" />
                      Sao chép đường dẫn để mở tay
                    </>
                  )}
                </button>
              </div>
            ) : detection.isIOS ? (
              <div className="mt-5 space-y-3">
                <div className="rounded-xl border-2 border-[#231F20] bg-[#FFF4DA] p-4 text-sm">
                  <p className="font-bold text-[#231F20]">
                    2 bước mở nhanh bằng Safari:
                  </p>
                  <ol className="mt-2.5 space-y-2.5 text-[#5C534E]">
                    <li className="flex items-start gap-2.5">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[#231F20] bg-[#FFB703] text-xs font-extrabold text-[#231F20]">
                        1
                      </span>
                      <span>
                        Chạm vào nút{" "}
                        <strong className="text-[#231F20]">⋯</strong> ở góc trên
                        hoặc biểu tượng{" "}
                        <Share className="mx-0.5 inline h-3.5 w-3.5 text-[#E63946]" />{" "}
                        Chia sẻ bên dưới màn hình.
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[#231F20] bg-[#FFB703] text-xs font-extrabold text-[#231F20]">
                        2
                      </span>
                      <span>
                        Chọn{" "}
                        <strong className="text-[#231F20]">
                          &ldquo;Mở bằng Safari&rdquo;
                        </strong>{" "}
                        <Compass className="mx-0.5 inline h-3.5 w-3.5 text-[#1D4E89]" />{" "}
                        (Open in Safari).
                      </span>
                    </li>
                  </ol>
                </div>

                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-[#231F20] bg-[#E63946] px-4 py-3 text-sm font-bold text-[#FFFBF0] shadow-festive-sm transition-transform hover:-translate-y-0.5 active:translate-y-0"
                >
                  {copied ? (
                    <>
                      <Check className="h-4 w-4" />
                      Đã sao chép — Dán vào Safari nhé!
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4" />
                      Sao chép đường dẫn
                    </>
                  )}
                </button>
              </div>
            ) : (
              <div className="mt-5 space-y-3">
                <p className="rounded-xl border-2 border-[#231F20] bg-[#FFF4DA] p-3 text-xs leading-relaxed text-[#5C534E]">
                  Hãy sao chép đường dẫn bên dưới và mở bằng trình duyệt{" "}
                  <strong className="text-[#231F20]">Chrome</strong> hoặc{" "}
                  <strong className="text-[#231F20]">Safari</strong>.
                </p>
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-[#231F20] bg-[#E63946] px-4 py-3 text-sm font-bold text-[#FFFBF0] shadow-festive-sm transition-transform hover:-translate-y-0.5 active:translate-y-0"
                >
                  {copied ? (
                    <>
                      <Check className="h-4 w-4" />
                      Đã sao chép đường dẫn!
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4" />
                      Sao chép đường dẫn
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </InAppBrowserContext.Provider>
  );
}

export function useInAppBrowser(): InAppBrowserContextValue {
  return useContext(InAppBrowserContext);
}
