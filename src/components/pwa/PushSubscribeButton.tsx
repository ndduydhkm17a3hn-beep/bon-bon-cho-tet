"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Bell,
  BellOff,
  CheckCircle2,
  Loader2,
  PlusSquare,
  Share,
  Smartphone,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useInAppBrowser } from "./InAppBrowserGuard";

export interface PushSubscribeButtonProps {
  recapSlug?: string;
  className?: string;
}

type PushStatus =
  | "checking"
  | "in-app"
  | "ios-safari"
  | "unsupported"
  | "ready"
  | "subscribing"
  | "subscribed";

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding)
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function PushSubscribeButton(props: PushSubscribeButtonProps) {
  const hasVapidKey = Boolean(
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim()
  );
  if (!hasVapidKey) {
    return null;
  }

  return <PushSubscribeButtonInner {...props} />;
}

function PushSubscribeButtonInner({
  recapSlug = "home",
  className,
}: PushSubscribeButtonProps) {
  const { isInApp, isIOS, openGuardModal } = useInAppBrowser();
  const [status, setStatus] = useState<PushStatus>("checking");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [showIosGuide, setShowIosGuide] = useState(false);

  // Hydration-safe capability & subscription check on client mount
  useEffect(() => {
    let cancelled = false;

    async function checkCapability() {
      if (isInApp) {
        if (!cancelled) setStatus("in-app");
        return;
      }

      const detectedIOS =
        isIOS || /iPhone|iPad|iPod/i.test(navigator.userAgent);
      const isStandalone =
        window.matchMedia("(display-mode: standalone)").matches ||
        Boolean(
          (navigator as Navigator & { standalone?: boolean }).standalone
        );

      if (detectedIOS && !isStandalone) {
        if (!cancelled) setStatus("ios-safari");
        return;
      }

      if (
        !("serviceWorker" in navigator) ||
        !("PushManager" in window) ||
        !("Notification" in window)
      ) {
        if (!cancelled) setStatus("unsupported");
        return;
      }

      try {
        const registration =
          (await navigator.serviceWorker.getRegistration("/sw.js")) ??
          (await navigator.serviceWorker.getRegistration());
        const existingSub = registration
          ? await registration.pushManager.getSubscription()
          : null;

        if (!cancelled) {
          if (Notification.permission === "granted" && existingSub) {
            setStatus("subscribed");
          } else {
            setStatus("ready");
          }
        }
      } catch {
        if (!cancelled) setStatus("ready");
      }
    }

    checkCapability();
    return () => {
      cancelled = true;
    };
  }, [isInApp, isIOS]);

  useEffect(() => {
    if (!showIosGuide) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setShowIosGuide(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showIosGuide]);

  const handleSubscribe = useCallback(async () => {
    setFeedback(null);

    // Case 1: In-App Browser (Zalo/Messenger/TikTok/FB)
    if (status === "in-app" || isInApp) {
      openGuardModal(
        "Trình duyệt trong ứng dụng không hỗ trợ hẹn chuông Giao thừa 00:00. Hãy mở bằng Chrome hoặc Safari nhé!"
      );
      return;
    }

    // Case 2: iOS Safari not installed to Home Screen
    if (status === "ios-safari") {
      setShowIosGuide(true);
      return;
    }

    // Case 5: Supported browser -> check VAPID public key first
    const vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
    if (!vapidPublicKey) {
      setFeedback(
        "Chức năng hẹn chuông 00:00 chưa sẵn sàng vì máy chủ chưa cấu hình khóa VAPID."
      );
      return;
    }

    setStatus("subscribing");

    try {
      const registration = await navigator.serviceWorker.register("/sw.js", {
        scope: "/",
      });
      await navigator.serviceWorker.ready;

      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setStatus("ready");
        setFeedback(
          permission === "denied"
            ? "Bạn đã chặn thông báo. Hãy mở Cài đặt trình duyệt để cho phép thông báo nhé!"
            : "Vui lòng chọn Cho phép thông báo để nhận chuông Giao thừa 00:00."
        );
        return;
      }

      let subscription = await registration.pushManager.getSubscription();
      if (!subscription) {
        const applicationServerKey = urlBase64ToUint8Array(vapidPublicKey);
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey,
        });
      }

      const subJson = subscription.toJSON();
      const endpoint = subJson.endpoint;
      const p256dh = subJson.keys?.p256dh;
      const auth = subJson.keys?.auth;

      if (!endpoint || !p256dh || !auth) {
        throw new Error("Không đọc được khóa đăng ký từ trình duyệt.");
      }

      const response = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          subscription: {
            endpoint,
            keys: {
              p256dh,
              auth,
            },
          },
          recapSlug: recapSlug || "home",
        }),
      });

      if (!response.ok) {
        let errorMessage = "Không thể lưu lịch hẹn chuông lúc này.";
        try {
          const errBody = (await response.json()) as { error?: string };
          if (errBody?.error) {
            errorMessage = errBody.error;
          }
        } catch {
          // Keep default error message
        }
        setStatus("ready");
        setFeedback(errorMessage);
        return;
      }

      setStatus("subscribed");
      setFeedback(null);
    } catch (error) {
      setStatus("ready");
      setFeedback(
        error instanceof Error && error.message
          ? error.message
          : "Không thể đăng ký hẹn chuông lúc này. Hãy thử lại sau nhé!"
      );
    }
  }, [isInApp, openGuardModal, recapSlug, status]);

  // Case 3: Unsupported browser
  if (status === "unsupported") {
    return (
      <div
        className={cn(
          "inline-flex items-center gap-2 rounded-xl border-2 border-[#231F20]/30 bg-[#FFF4DA]/80 px-4 py-2.5 text-xs font-medium text-[#5C534E]",
          className
        )}
      >
        <BellOff className="h-4 w-4 shrink-0 text-[#5C534E]" />
        <span>Trình duyệt này chưa hỗ trợ thông báo đẩy 00:00 Giao thừa.</span>
      </div>
    );
  }

  // Case 4: Already subscribed
  if (status === "subscribed") {
    return (
      <div
        className={cn(
          "inline-flex items-center justify-center gap-2 rounded-xl border-2 border-[#231F20] bg-[#1B998B] px-4 py-3 text-sm font-bold text-[#FFFBF0] shadow-festive-sm",
          className
        )}
        role="status"
      >
        <CheckCircle2 className="h-4 w-4 shrink-0" />
        <span>Đã hẹn chuông 00:00 Đinh Mùi ✓</span>
      </div>
    );
  }

  return (
    <div className={cn("inline-flex flex-col items-center gap-2", className)}>
      <button
        type="button"
        onClick={handleSubscribe}
        disabled={status === "checking" || status === "subscribing"}
        className="inline-flex w-full items-center justify-center gap-2 rounded-xl border-2 border-[#231F20] bg-[#FFB703] px-5 py-3 text-sm font-bold text-[#231F20] shadow-festive-sm transition-transform hover:-translate-y-0.5 active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-70"
      >
        {status === "subscribing" ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Đang đặt chuông Giao thừa...</span>
          </>
        ) : (
          <>
            <Bell className="h-4 w-4" />
            <span>Hẹn chuông Giao thừa 00:00</span>
          </>
        )}
      </button>

      {feedback && (
        <p
          role="alert"
          className="max-w-xs text-center text-xs font-medium leading-relaxed text-[#E63946]"
        >
          {feedback}
        </p>
      )}

      {showIosGuide && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-[#231F20]/70 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ios-a2hs-title"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              setShowIosGuide(false);
            }
          }}
        >
          <div className="relative w-full max-w-md rounded-2xl border-2 border-[#231F20] bg-[#FFFBF0] p-6 text-left text-[#231F20] shadow-festive">
            <button
              type="button"
              onClick={() => setShowIosGuide(false)}
              aria-label="Đóng hướng dẫn"
              className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full border-2 border-[#231F20] bg-[#FFF4DA] text-[#231F20] transition-transform hover:scale-105 active:scale-95"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="mb-3 inline-flex items-center gap-2 rounded-full border-2 border-[#231F20] bg-[#FFB703] px-3 py-1 text-xs font-bold uppercase tracking-wide text-[#231F20]">
              <Smartphone className="h-4 w-4" />
              Hướng dẫn trên iPhone / iPad
            </div>

            <h3
              id="ios-a2hs-title"
              className="font-display text-xl font-extrabold text-[#231F20]"
            >
              Thêm vào Màn hình chính để nhận chuông 00:00
            </h3>

            <p className="mt-2 text-sm leading-relaxed text-[#5C534E]">
              Apple Safari yêu cầu thêm trang web vào Màn hình chính trước khi
              bật thông báo đẩy đón Giao thừa Đinh Mùi 2027.
            </p>

            <ol className="mt-4 space-y-3 rounded-xl border-2 border-[#231F20] bg-[#FFF4DA] p-4 text-sm text-[#5C534E]">
              <li className="flex items-start gap-2.5">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[#231F20] bg-[#FFB703] text-xs font-extrabold text-[#231F20]">
                  1
                </span>
                <span>
                  Chạm biểu tượng{" "}
                  <Share className="mx-0.5 inline h-4 w-4 text-[#1D4E89]" />{" "}
                  <strong className="text-[#231F20]">Chia sẻ (Share)</strong> ở
                  thanh công cụ phía dưới Safari.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[#231F20] bg-[#FFB703] text-xs font-extrabold text-[#231F20]">
                  2
                </span>
                <span>
                  Cuộn xuống chọn{" "}
                  <PlusSquare className="mx-0.5 inline h-4 w-4 text-[#E63946]" />{" "}
                  <strong className="text-[#231F20]">
                    &ldquo;Thêm vào MH chính&rdquo; (Add to Home Screen)
                  </strong>
                  , sau đó mở lại biểu tượng{" "}
                  <strong className="text-[#231F20]">Chở Tết 2027</strong> từ
                  màn hình chính và nhấn hẹn chuông!
                </span>
              </li>
            </ol>

            <button
              type="button"
              onClick={() => setShowIosGuide(false)}
              className="mt-4 flex w-full items-center justify-center rounded-xl border-2 border-[#231F20] bg-[#E63946] px-4 py-2.5 text-sm font-bold text-[#FFFBF0] shadow-festive-sm transition-transform hover:-translate-y-0.5 active:translate-y-0"
            >
              Đã hiểu!
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
