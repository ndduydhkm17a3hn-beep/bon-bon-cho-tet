"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import confetti from "canvas-confetti";
import { Fireworks } from "fireworks-js";
import NumberFlow from "@number-flow/react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  ArrowLeft,
  Check,
  Clock,
  FastForward,
  Flame,
  Images,
  Lock,
  Play,
  Plus,
  Send,
  Share2,
  Sparkles,
  Volume2,
  VolumeX,
  Wand2,
  X,
} from "lucide-react";
import type { CardFrame, Moment, RecapData, SeasonId } from "@/types/recap";
import {
  computeRecapStats,
  formatVietnameseDate,
  getSeasonByDate,
  getTimeRemainingToNYE,
  type TimeRemaining,
} from "@/lib/lunar-seasons";
import {
  ALL_COLLECTIBLES,
  type CollectibleId,
} from "@/data/cultural-collectibles";
import { MANIFEST_PRESETS } from "@/data/trends-2026";
import { audioManager } from "@/lib/audio-manager";
import {
  PHOTO_START_Z,
  PHOTO_STEP_Z,
  getRibbonEndZ,
} from "@/components/lantern-lake/LanternPhotoRibbon";
import { PhotoInspectorModal } from "@/components/recap/PhotoInspectorModal";
import { LuckyDrawModal } from "@/components/recap/LuckyDrawModal";
import { PushSubscribeButton } from "@/components/pwa/PushSubscribeButton";
import { cn } from "@/lib/utils";

const MirrorLakeScene = dynamic(
  () =>
    import("@/components/lantern-lake/MirrorLakeScene").then(
      (mod) => mod.MirrorLakeScene
    ),
  {
    ssr: false,
    loading: () => (
      <div
        aria-hidden="true"
        className="fixed inset-0 z-0 bg-[radial-gradient(ellipse_at_bottom,#2B121D_0%,#150B1C_42%,#07060D_100%)]"
      />
    ),
  }
);

export interface LanternLakeExperienceProps {
  data: RecapData;
  slug?: string;
  isPreview?: boolean;
}

const VALID_COLLECTIBLE_IDS = new Set<string>(
  ALL_COLLECTIBLES.map((item) => item.id)
);

function isValidCollectibleId(id: unknown): id is CollectibleId {
  return typeof id === "string" && VALID_COLLECTIBLE_IDS.has(id);
}

function getDefaultNocturnalFrame(frame: CardFrame): CardFrame {
  // Harmonize the bright cream "nang-som" default with the nocturnal Mirror Lake night sky
  // while keeping all 4 frame themes interactively selectable via the frame switcher pills.
  return frame === "nang-som" ? "son-mai" : frame;
}

const SEASON_DISPLAY: Record<SeasonId, string> = {
  xuan: "Mùa Xuân",
  ha: "Mùa Hạ",
  thu: "Mùa Thu",
  dong: "Mùa Đông",
};

const WAYPOINT_LABELS: readonly { id: SeasonId | "nye"; label: string }[] = [
  { id: "xuan", label: "Xuân" },
  { id: "ha", label: "Hạ" },
  { id: "thu", label: "Thu" },
  { id: "dong", label: "Đông" },
  { id: "nye", label: "Giao Thừa" },
] as const;

const TIME_UNITS = [
  { key: "days", label: "Ngày" },
  { key: "hours", label: "Giờ" },
  { key: "minutes", label: "Phút" },
  { key: "seconds", label: "Giây" },
] as const;

const FRAME_OPTIONS: readonly {
  id: CardFrame;
  label: string;
  swatchBg: string;
  swatchBorder: string;
}[] = [
  { id: "nang-som", label: "Nắng sớm", swatchBg: "#FFF4DA", swatchBorder: "#E63946" },
  { id: "son-mai", label: "Sơn mài", swatchBg: "#5C0C12", swatchBorder: "#FFD166" },
  { id: "gom-men-lam", label: "Gốm men lam", swatchBg: "#F9FAFB", swatchBorder: "#1D4E89" },
  { id: "tho-cam", label: "Thổ cẩm", swatchBg: "#C1121F", swatchBorder: "#1B998B" },
] as const;

const GOLD_SHIMMER_COLORS = ["#FFD166", "#FFF3C4", "#FF8FA3", "#E63946"];
const ALBUM_PAGE_SIZE = 24;
const MAX_WISH_LEN = 60;

export function LanternLakeExperience({
  data,
  slug = "home",
  isPreview = false,
}: LanternLakeExperienceProps) {
  const prefersReducedMotion = useReducedMotion();
  const stageRef = useRef<HTMLDivElement | null>(null);
  const fireworksHostRef = useRef<HTMLDivElement | null>(null);

  // Smooth damped glide progress (0..1) consumed directly by MirrorLakeScene at 60fps
  const targetProgressRef = useRef<number>(0);
  const progressRef = useRef<number>(0);

  const stats = useMemo(() => computeRecapStats(data), [data]);
  const allMoments = useMemo(
    () => data.chapters.flatMap((chapter) => chapter.moments),
    [data.chapters]
  );

  // Compute exact normalized progress stops matching MirrorLakeScene's camera Z mapping
  const getProgressForPhotoIndex = useCallback(
    (photoIndex: number): number => {
      const count = allMoments.length;
      if (count === 0) return 0.1;
      const startCamZ = PHOTO_START_Z + 11.5;
      const endCamZ = getRibbonEndZ(count) + 22;
      const span = endCamZ - startCamZ;
      if (Math.abs(span) < 1e-4) return 0.1;
      const photoZ = PHOTO_START_Z - photoIndex * PHOTO_STEP_Z;
      const idealCamZ = photoZ + 11.5;
      return Math.max(0, Math.min(0.88, (idealCamZ - startCamZ) / span));
    },
    [allMoments.length]
  );

  const waypointStops = useMemo(() => {
    const total = allMoments.length;
    const seasonStarts: Record<SeasonId, number> = {
      xuan: 0.04,
      ha: 0.28,
      thu: 0.52,
      dong: 0.74,
    };

    if (total > 0) {
      let running = 0;
      for (const ch of data.chapters) {
        if (ch.moments.length > 0) {
          seasonStarts[ch.id] = getProgressForPhotoIndex(running);
        }
        running += ch.moments.length;
      }
    }

    return [
      { id: "xuan" as const, label: "Xuân", t: seasonStarts.xuan },
      { id: "ha" as const, label: "Hạ", t: seasonStarts.ha },
      { id: "thu" as const, label: "Thu", t: seasonStarts.thu },
      { id: "dong" as const, label: "Đông", t: seasonStarts.dong },
      { id: "nye" as const, label: "Giao Thừa", t: 0.96 },
    ];
  }, [allMoments.length, data.chapters, getProgressForPhotoIndex]);

  // Core Experience State
  const [hasEntered, setHasEntered] = useState<boolean>(isPreview);
  const [era, setEra] = useState<"2026" | "2027">("2026");
  const [isTestMode, setIsTestMode] = useState<boolean>(false);
  const [isGoldenFlashing, setIsGoldenFlashing] = useState<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(false);

  // Synchronized HUD state (throttled updates)
  const [displayProgress, setDisplayProgress] = useState<number>(0);
  const [focusedIndex, setFocusedIndex] = useState<number>(0);
  const [hasInteracted, setHasInteracted] = useState<boolean>(false);
  const [nyeDrawerDismissed, setNyeDrawerDismissed] = useState<boolean>(false);

  // Wish Lantern & 3D Fireworks Triggers
  const [wishText, setWishText] = useState<string>("");
  const [launchedWish, setLaunchedWish] = useState<string>("");
  const [wishLaunchId, setWishLaunchId] = useState<number>(0);
  const [burstRequest, setBurstRequest] = useState<{
    id: number;
    x: number;
    y: number;
  } | null>(null);

  // Real-time NYE Clock & 5s Test Climax
  const [timeRemaining, setTimeRemaining] = useState<TimeRemaining | null>(
    null
  );
  const [isTestCountdown, setIsTestCountdown] = useState<boolean>(false);
  const [testSecondsLeft, setTestSecondsLeft] = useState<number | null>(null);

  // Modals & Overlays
  const [inspectedMoment, setInspectedMoment] = useState<Moment | null>(null);
  const [inspectorStartSlideshow, setInspectorStartSlideshow] =
    useState<boolean>(false);
  const [isAlbumOpen, setIsAlbumOpen] = useState<boolean>(false);
  const [albumSeasonFilter, setAlbumSeasonFilter] = useState<SeasonId | "all">(
    "all"
  );
  const [albumVisibleCount, setAlbumVisibleCount] =
    useState<number>(ALBUM_PAGE_SIZE);
  const [isLuckyDrawOpen, setIsLuckyDrawOpen] = useState<boolean>(false);
  const [finaleCardVisible, setFinaleCardVisible] = useState<boolean>(true);

  // Hidden Easter Egg (for Grand Fortune in LuckyDrawModal)
  const [collectedIds, setCollectedIds] = useState<CollectibleId[]>([]);
  const collectedIdsRef = useRef<CollectibleId[]>([]);

  // Era 2027 3D-Tilt Greeting Card State (default to royal Sơn Mài over the night lake when cardFrame is bright cream)
  const [activeFrame, setActiveFrame] = useState<CardFrame>(() =>
    getDefaultNocturnalFrame(data.cardFrame)
  );
  const [cardTilt, setCardTilt] = useState<{
    rx: number;
    ry: number;
    gx: number;
    gy: number;
  }>({ rx: 0, ry: 0, gx: 50, gy: 50 });
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Refs for cleanup
  const wasBeforeNyeRef = useRef<boolean | null>(null);
  const eraRef = useRef<"2026" | "2027">("2026");
  const lastClimaxTickRef = useRef<number | null>(null);
  const burstIdRef = useRef<number>(0);
  const testIntervalRef = useRef<number | null>(null);
  const flashSwitchTimerRef = useRef<number | null>(null);
  const flashEndTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const confettiTimersRef = useRef<number[]>([]);

  useEffect(() => {
    setActiveFrame(getDefaultNocturnalFrame(data.cardFrame));
  }, [data.cardFrame]);

  useEffect(() => {
    eraRef.current = era;
  }, [era]);

  useEffect(() => {
    collectedIdsRef.current = collectedIds;
  }, [collectedIds]);

  // 1. Sync html[data-era] + guaranteed cleanup on unmount
  useEffect(() => {
    document.documentElement.dataset.era = era;
  }, [era]);

  useEffect(() => {
    return () => {
      document.documentElement.dataset.era = "2026";
      if (eraRef.current === "2027") {
        audioManager.revertTo2026();
      }
      if (testIntervalRef.current !== null)
        window.clearInterval(testIntervalRef.current);
      if (flashSwitchTimerRef.current !== null)
        window.clearTimeout(flashSwitchTimerRef.current);
      if (flashEndTimerRef.current !== null)
        window.clearTimeout(flashEndTimerRef.current);
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      confettiTimersRef.current.forEach((t) => window.clearTimeout(t));
    };
  }, []);

  // 2. Sync audio mute state
  useEffect(() => {
    setIsMuted(audioManager.getIsMuted());
    return audioManager.subscribe(setIsMuted);
  }, []);

  // 3. Hydrate hidden egg collectible from sessionStorage
  useEffect(() => {
    const storageKey = `tet-trunk-${slug}`;
    try {
      const raw = window.sessionStorage.getItem(storageKey);
      if (!raw) {
        setCollectedIds([]);
        return;
      }
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        setCollectedIds(Array.from(new Set(parsed.filter(isValidCollectibleId))));
      }
    } catch {
      // Ignore unavailable sessionStorage
    }
  }, [slug]);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
    }, 3400);
  }, []);

  // 4. Silky 1-Finger Touch Swipe + Mouse Wheel + Keyboard Inertia Driver
  const isModalBlocking =
    Boolean(inspectedMoment) ||
    isAlbumOpen ||
    isLuckyDrawOpen ||
    isTestCountdown;

  useEffect(() => {
    if (!hasEntered || era !== "2026") return;

    const stageEl = stageRef.current;
    if (!stageEl) return;

    const isInsideInteractiveScroll = (target: EventTarget | null): boolean => {
      if (!(target instanceof HTMLElement)) return false;
      return Boolean(target.closest("[data-lake-panel], input, textarea"));
    };

    const isEditable = (target: EventTarget | null): boolean => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      return (
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        target.isContentEditable
      );
    };

    // Scale sensitivity gracefully so small & huge Locket albums both feel smooth
    const wheelSensitivity = Math.min(
      0.00055,
      Math.max(0.00018, 0.0042 / Math.max(8, allMoments.length + 3))
    );
    const touchSensitivity = Math.min(
      0.0014,
      Math.max(0.00045, 0.011 / Math.max(8, allMoments.length + 3))
    );

    const advanceTarget = (delta: number) => {
      const next = Math.max(0, Math.min(1, targetProgressRef.current + delta));
      targetProgressRef.current = next;
      setHasInteracted(true);
      if (next < 0.86) {
        setNyeDrawerDismissed(false);
      }
    };

    const handleWheel = (e: WheelEvent) => {
      if (isModalBlocking || isInsideInteractiveScroll(e.target)) return;
      e.preventDefault();
      const dominant =
        Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      advanceTarget(dominant * wheelSensitivity);
    };

    let activeTouchId: number | null = null;
    let lastTouchX = 0;
    let lastTouchY = 0;

    const handleTouchStart = (e: TouchEvent) => {
      if (isModalBlocking || isInsideInteractiveScroll(e.target)) return;
      if (e.touches.length !== 1) {
        activeTouchId = null;
        return;
      }
      const touch = e.touches[0];
      activeTouchId = touch.identifier;
      lastTouchX = touch.clientX;
      lastTouchY = touch.clientY;
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (
        isModalBlocking ||
        activeTouchId === null ||
        e.touches.length !== 1
      ) {
        return;
      }
      const touch = Array.from(e.touches).find(
        (t) => t.identifier === activeTouchId
      );
      if (!touch) return;

      const dx = lastTouchX - touch.clientX;
      const dy = lastTouchY - touch.clientY;
      lastTouchX = touch.clientX;
      lastTouchY = touch.clientY;

      const dominant = Math.abs(dy) >= Math.abs(dx) ? dy : dx;
      if (Math.abs(dominant) > 0.5) {
        e.preventDefault();
        advanceTarget(dominant * touchSensitivity);
      }
    };

    const handleTouchEnd = () => {
      activeTouchId = null;
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (isModalBlocking || isEditable(e.target)) return;
      const step = Math.min(0.11, Math.max(0.035, 1 / Math.max(8, allMoments.length + 2)));
      if (
        e.key === "ArrowDown" ||
        e.key === "ArrowRight" ||
        e.key === " "
      ) {
        e.preventDefault();
        advanceTarget(step);
      } else if (e.key === "ArrowUp" || e.key === "ArrowLeft") {
        e.preventDefault();
        advanceTarget(-step);
      }
    };

    stageEl.addEventListener("wheel", handleWheel, { passive: false });
    stageEl.addEventListener("touchstart", handleTouchStart, { passive: true });
    stageEl.addEventListener("touchmove", handleTouchMove, { passive: false });
    stageEl.addEventListener("touchend", handleTouchEnd, { passive: true });
    stageEl.addEventListener("touchcancel", handleTouchEnd, { passive: true });
    window.addEventListener("keydown", handleKeyDown);

    // Damped inertia RAF loop smoothly easing progressRef -> targetProgressRef
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let rafId = 0;
    let lastTime = performance.now();
    let lastReportedProgress = progressRef.current;

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const diff = targetProgressRef.current - progressRef.current;
      if (Math.abs(diff) > 0.0001) {
        const damping = reduced ? 16 : 6.2;
        progressRef.current += diff * (1 - Math.exp(-damping * dt));
      } else {
        progressRef.current = targetProgressRef.current;
      }

      if (Math.abs(progressRef.current - lastReportedProgress) > 0.0035) {
        lastReportedProgress = progressRef.current;
        setDisplayProgress(progressRef.current);
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      stageEl.removeEventListener("wheel", handleWheel);
      stageEl.removeEventListener("touchstart", handleTouchStart);
      stageEl.removeEventListener("touchmove", handleTouchMove);
      stageEl.removeEventListener("touchend", handleTouchEnd);
      stageEl.removeEventListener("touchcancel", handleTouchEnd);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [allMoments.length, era, hasEntered, isModalBlocking]);

  // 5. Subtle fireworks-js accent layer during Era 2027 (strict fw.stop(true) cleanup)
  useEffect(() => {
    if (!hasEntered || era !== "2027") return;
    const host = fireworksHostRef.current;
    if (!host) return;

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    if (reducedMotion) return;

    const isMobileViewport = window.innerWidth < 768;

    const fw = new Fireworks(host, {
      autoresize: true,
      opacity: 0.42,
      acceleration: 1.02,
      friction: 0.97,
      gravity: 1.4,
      particles: isMobileViewport ? 38 : 64,
      traceLength: 3,
      traceSpeed: 8,
      explosion: isMobileViewport ? 4 : 6,
      intensity: isMobileViewport ? 14 : 24,
      flickering: 38,
      lineStyle: "round",
      hue: { min: 15, max: 52 }, // Warm champagne-gold & amber-crimson harmony
      delay: {
        min: isMobileViewport ? 38 : 24,
        max: isMobileViewport ? 72 : 48,
      },
      rocketsPoint: { min: 18, max: 82 },
      lineWidth: {
        explosion: { min: 1.1, max: 2.6 },
        trace: { min: 0.8, max: 1.6 },
      },
      brightness: { min: 62, max: 90 },
      decay: { min: 0.016, max: 0.03 },
      mouse: { click: false, move: false, max: 1 },
    });

    fw.start();

    return () => {
      fw.stop(true);
    };
  }, [hasEntered, era]);

  // 6. Golden Flash Transition -> Era 2027 Mirror Lake Fireworks Finale
  const triggerGoldenFlashTo2027 = useCallback((nextIsTestMode: boolean) => {
    if (flashSwitchTimerRef.current !== null) {
      window.clearTimeout(flashSwitchTimerRef.current);
    }
    if (flashEndTimerRef.current !== null) {
      window.clearTimeout(flashEndTimerRef.current);
    }
    confettiTimersRef.current.forEach((t) => window.clearTimeout(t));
    confettiTimersRef.current = [];

    setIsGoldenFlashing(true);

    flashSwitchTimerRef.current = window.setTimeout(() => {
      setInspectedMoment(null);
      setIsAlbumOpen(false);
      targetProgressRef.current = 0.96;
      progressRef.current = 0.96;
      setDisplayProgress(0.96);

      setIsTestMode(nextIsTestMode);
      setEra("2027");
      setFinaleCardVisible(true);

      audioManager.playSfx("cong-chieng");
      audioManager.crossfadeTo2027();

      const reduced = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches;
      if (!reduced) {
        confetti({
          particleCount: 65,
          spread: 80,
          origin: { x: 0.5, y: 0.36 },
          colors: GOLD_SHIMMER_COLORS,
          disableForReducedMotion: true,
        });
        confettiTimersRef.current.push(
          window.setTimeout(() => {
            confetti({
              particleCount: 40,
              angle: 60,
              spread: 58,
              origin: { x: 0.14, y: 0.62 },
              colors: GOLD_SHIMMER_COLORS,
              disableForReducedMotion: true,
            });
          }, 420),
          window.setTimeout(() => {
            confetti({
              particleCount: 40,
              angle: 120,
              spread: 58,
              origin: { x: 0.86, y: 0.62 },
              colors: GOLD_SHIMMER_COLORS,
              disableForReducedMotion: true,
            });
          }, 840)
        );
      }
    }, 260);

    flashEndTimerRef.current = window.setTimeout(() => {
      setIsGoldenFlashing(false);
    }, 780);
  }, []);

  // 7. Real-time NYE Clock (hydration-safe)
  useEffect(() => {
    const initial = getTimeRemainingToNYE();
    wasBeforeNyeRef.current = !initial.isAfterNYE;
    setTimeRemaining(initial);

    const interval = window.setInterval(() => {
      const next = getTimeRemainingToNYE();
      setTimeRemaining((prev) => {
        if (
          !prev ||
          prev.days !== next.days ||
          prev.hours !== next.hours ||
          prev.minutes !== next.minutes ||
          prev.seconds !== next.seconds ||
          prev.isAfterNYE !== next.isAfterNYE ||
          (next.totalMs > 0 && next.totalMs <= 10_500)
        ) {
          return next;
        }
        return prev;
      });

      if (wasBeforeNyeRef.current && next.isAfterNYE) {
        wasBeforeNyeRef.current = false;
        if (testIntervalRef.current !== null) {
          window.clearInterval(testIntervalRef.current);
          testIntervalRef.current = null;
        }
        setIsTestCountdown(false);
        setTestSecondsLeft(null);
        triggerGoldenFlashTo2027(false);
      }
    }, 250);

    return () => window.clearInterval(interval);
  }, [triggerGoldenFlashTo2027]);

  // 8. Final 5s/10s Heartbeat Countdown + phach-flip tick
  let climaxSecond: number | null = null;
  if (
    isTestCountdown &&
    testSecondsLeft !== null &&
    testSecondsLeft >= 1 &&
    testSecondsLeft <= 5
  ) {
    climaxSecond = testSecondsLeft;
  } else if (
    !isTestCountdown &&
    era === "2026" &&
    timeRemaining !== null &&
    !timeRemaining.isAfterNYE &&
    timeRemaining.totalMs > 0 &&
    timeRemaining.totalMs <= 10_000
  ) {
    climaxSecond = Math.min(
      10,
      Math.max(1, Math.ceil(timeRemaining.totalMs / 1000))
    );
  }

  useEffect(() => {
    if (climaxSecond !== null && climaxSecond !== lastClimaxTickRef.current) {
      lastClimaxTickRef.current = climaxSecond;
      audioManager.playSfx("phach-flip");
    } else if (climaxSecond === null) {
      lastClimaxTickRef.current = null;
    }
  }, [climaxSecond]);

  // Close album on Escape
  useEffect(() => {
    if (!isAlbumOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsAlbumOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isAlbumOpen]);

  // Actions
  const handleStartLanternLake = useCallback(() => {
    audioManager.unlockAndStart();
    setHasEntered(true);
    setWishLaunchId((prev) => prev + 1);

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!reduced) {
      confetti({
        particleCount: 42,
        spread: 68,
        origin: { x: 0.5, y: 0.68 },
        colors: GOLD_SHIMMER_COLORS,
        disableForReducedMotion: true,
      });
    }
  }, []);

  const handleToggleMute = useCallback(() => {
    const nextMuted = audioManager.toggleMute();
    setIsMuted(nextMuted);
  }, []);

  const handleGlideTo = useCallback((targetT: number) => {
    const clamped = Math.max(0, Math.min(1, targetT));
    targetProgressRef.current = clamped;
    setHasInteracted(true);
    if (clamped >= 0.9) {
      setNyeDrawerDismissed(false);
    }
  }, []);

  const handleJumpToMoment = useCallback(
    (moment: Moment, openInspector = false) => {
      const idx = allMoments.findIndex((m) => m.id === moment.id);
      if (idx >= 0 && allMoments.length > 0) {
        targetProgressRef.current = getProgressForPhotoIndex(idx);
        setFocusedIndex(idx);
        setHasInteracted(true);
      }
      if (openInspector) {
        setInspectorStartSlideshow(false);
        setInspectedMoment(moment);
      }
    },
    [allMoments, getProgressForPhotoIndex]
  );

  const handleLaunchWishLantern = useCallback(
    (e?: React.FormEvent) => {
      if (e) e.preventDefault();
      const trimmed = wishText.trim();
      setWishLaunchId((prev) => prev + 1);
      setWishText("");
      audioManager.playSfx("collect-ting");
      if (trimmed.length > 0) {
        setLaunchedWish(trimmed);
        showToast(`🏮 Đã thả đèn ước nguyện: “${trimmed}”`);
      } else {
        showToast("🏮 Một chiếc đèn trời Đinh Mùi 2027 vừa bay lên!");
      }
    },
    [showToast, wishText]
  );

  const handleStartTestCountdown = useCallback(() => {
    if (testIntervalRef.current !== null) {
      window.clearInterval(testIntervalRef.current);
      testIntervalRef.current = null;
    }

    audioManager.playSfx("phach-flip");
    setIsTestCountdown(true);
    setTestSecondsLeft(5);

    let remaining = 5;
    testIntervalRef.current = window.setInterval(() => {
      remaining -= 1;
      if (remaining >= 1) {
        setTestSecondsLeft(remaining);
      } else {
        if (testIntervalRef.current !== null) {
          window.clearInterval(testIntervalRef.current);
          testIntervalRef.current = null;
        }
        setIsTestCountdown(false);
        setTestSecondsLeft(null);
        triggerGoldenFlashTo2027(true);
      }
    }, 1000);
  }, [triggerGoldenFlashTo2027]);

  const handleExitTestMode = useCallback(() => {
    audioManager.revertTo2026();
    setIsLuckyDrawOpen(false);
    setIsTestMode(false);
    setEra("2026");
    targetProgressRef.current = 0.96;
    setNyeDrawerDismissed(false);
  }, []);

  const handleSkyClick = useCallback((ndcX: number, ndcY: number) => {
    burstIdRef.current += 1;
    setBurstRequest({ id: burstIdRef.current, x: ndcX, y: ndcY });
    audioManager.playSfx("firework-pop");
  }, []);

  const handleCollectHiddenEgg = useCallback(() => {
    const id: CollectibleId = "quat-giay-to-he";
    if (collectedIdsRef.current.includes(id)) return;

    const updated = [...collectedIdsRef.current, id];
    collectedIdsRef.current = updated;
    setCollectedIds(updated);

    try {
      window.sessionStorage.setItem(
        `tet-trunk-${slug}`,
        JSON.stringify(updated)
      );
    } catch {
      // Ignore sessionStorage errors
    }

    audioManager.playSfx("collect-ting");
    showToast("🪭 Đã tìm thấy Quạt giấy & Tò he — Quẻ Thượng Cát đã mở khóa!");
  }, [showToast, slug]);

  const handleShareCard = useCallback(async () => {
    const shareUrl =
      typeof window !== "undefined"
        ? slug === "home"
          ? window.location.origin
          : `${window.location.origin}/r/${slug}`
        : "/";
    const shareTitle = `Đêm Hội Hoa Đăng 2027 — Thiệp từ ${data.ownerName}`;
    const shareText = `Mời bạn ghé Đêm Hội Hoa Đăng trên Hồ Gương, thả đèn ước nguyện và mở thiệp Xuân Đinh Mùi 2027 từ ${data.ownerName}.`;

    if (
      typeof navigator !== "undefined" &&
      typeof navigator.share === "function"
    ) {
      try {
        await navigator.share({
          title: shareTitle,
          text: shareText,
          url: shareUrl,
        });
        showToast("Đã mở hộp thoại chia sẻ thiệp Tết.");
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
      }
    }

    if (typeof navigator !== "undefined" && navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(shareUrl);
        showToast("Đã sao chép liên kết Đêm Hội Hoa Đăng.");
        return;
      } catch {
        // Fallback below
      }
    }

    showToast(`Liên kết thiệp: ${shareUrl}`);
  }, [data.ownerName, showToast, slug]);

  const handleCardPointerMove = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      if (prefersReducedMotion || e.pointerType === "touch") return;
      const rect = e.currentTarget.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const px = (e.clientX - rect.left) / rect.width;
      const py = (e.clientY - rect.top) / rect.height;
      setCardTilt({
        rx: -(py - 0.5) * 10,
        ry: (px - 0.5) * 12,
        gx: Math.round(px * 100),
        gy: Math.round(py * 100),
      });
    },
    [prefersReducedMotion]
  );

  const handleCardPointerLeave = useCallback(() => {
    setCardTilt({ rx: 0, ry: 0, gx: 50, gy: 50 });
  }, []);

  // Derived editorial state
  const safeFocusedIndex =
    allMoments.length > 0
      ? Math.max(0, Math.min(allMoments.length - 1, focusedIndex))
      : 0;
  const focusedMoment = allMoments[safeFocusedIndex] ?? null;
  const focusedSeason: SeasonId = focusedMoment
    ? getSeasonByDate(focusedMoment.takenAt)
    : "xuan";

  const isAtNyeSanctuary =
    hasEntered && era === "2026" && displayProgress >= 0.9;
  const showCountdownModal = isAtNyeSanctuary && !nyeDrawerDismissed;
  const showFloatingCaption =
    hasEntered &&
    era === "2026" &&
    displayProgress < 0.86 &&
    !showCountdownModal &&
    !isAlbumOpen &&
    !inspectedMoment &&
    !isLuckyDrawOpen &&
    climaxSecond === null &&
    Boolean(focusedMoment);
  const activeTimelineWaypoint: SeasonId | "nye" =
    displayProgress >= 0.9 ? "nye" : focusedSeason;
  const isAfterNYE = timeRemaining?.isAfterNYE ?? false;
  const hasHiddenEgg = collectedIds.includes("quat-giay-to-he");
  const isDarkFrame = activeFrame === "son-mai";
  const isCeramicFrame = activeFrame === "gom-men-lam";
  const wishIsSealed = data.lockWishUntilNYE && isTestMode;
  const wishPresets = MANIFEST_PRESETS[data.enableTrend2026 ? "trend" : "classic"];

  const filteredAlbumMoments = useMemo(() => {
    if (albumSeasonFilter === "all") return allMoments;
    const found = data.chapters.find((c) => c.id === albumSeasonFilter);
    return found?.moments ?? [];
  }, [albumSeasonFilter, allMoments, data.chapters]);

  const visibleAlbumMoments = useMemo(
    () => filteredAlbumMoments.slice(0, albumVisibleCount),
    [albumVisibleCount, filteredAlbumMoments]
  );

  const formattedCounter =
    allMoments.length > 0
      ? `${String(safeFocusedIndex + 1).padStart(2, "0")} / ${String(
          allMoments.length
        ).padStart(2, "0")}`
      : "00 / 00";

  return (
    <div
      ref={stageRef}
      className="fixed inset-0 h-dvh w-screen overflow-hidden bg-[#07060D] text-[#FFF8EC] select-none"
    >
      {/* ================= LIVE 3D MIRROR LAKE LANTERN FESTIVAL ================= */}
      <MirrorLakeScene
        moments={allMoments}
        entered={hasEntered}
        era={era}
        progressRef={progressRef}
        wishLaunchId={wishLaunchId}
        burstRequest={burstRequest}
        onSelectMoment={(m) => {
          setInspectorStartSlideshow(false);
          setInspectedMoment(m);
        }}
        onFocusIndexChange={setFocusedIndex}
        onSkyClick={handleSkyClick}
      />

      {/* ================= OPENING CURTAIN (!hasEntered) ================= */}
      <AnimatePresence>
        {!hasEntered && (
          <motion.section
            key="lantern-opening-curtain"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, y: -18 }
            }
            transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
            aria-label="Đêm Hội Hoa Đăng trên Hồ Gương"
            className="pointer-events-none fixed inset-0 z-30 flex flex-col items-center justify-between px-6 py-10 sm:py-14 text-center"
          >
            {/* Subtle obsidian radial vignette for quiet museum legibility */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(7,6,13,0.18)_0%,rgba(7,6,13,0.62)_100%)]"
            />

            {/* Top Preview Skip */}
            <div className="pointer-events-auto relative z-10 min-h-[28px]">
              {isPreview && (
                <button
                  type="button"
                  onClick={() => setHasEntered(true)}
                  className="inline-flex cursor-pointer items-center gap-1.5 border border-[#FFD166]/35 bg-[#07060D]/60 px-3.5 py-1 text-xs font-medium text-[#FFD166] backdrop-blur-md hover:bg-[#07060D]/85 transition-colors rounded-full"
                >
                  <FastForward className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Bỏ qua màn mở đầu</span>
                </button>
              )}
            </div>

            {/* Center Editorial Title Lockup with soft obsidian radial scrim for crisp legibility over bokeh & water glint */}
            <div className="pointer-events-auto relative z-10 flex max-w-xl flex-col items-center">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -inset-x-12 -inset-y-10 -z-10 rounded-[48px] bg-[radial-gradient(ellipse_at_center,rgba(7,6,13,0.78)_0%,rgba(7,6,13,0.44)_58%,transparent_100%)]"
              />
              <div
                aria-hidden="true"
                className="mb-4 h-px w-20 bg-gradient-to-r from-transparent via-[#FFD166]/80 to-transparent"
              />
              <p className="font-mono text-[11px] sm:text-xs font-medium tracking-[0.28em] text-[#FFD166]/95 drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)]">
                BÍNH NGỌ 2026 — ĐINH MÙI 2027
              </p>

              <h1 className="mt-4 font-calligraphy text-5xl sm:text-7xl font-bold leading-tight text-[#FFD166] drop-shadow-[0_6px_32px_rgba(0,0,0,0.85)]">
                Đêm Hội Hoa Đăng
              </h1>

              <p className="mt-3 text-sm sm:text-base font-medium tracking-wide text-[#FFF8EC]/95 drop-shadow-[0_2px_12px_rgba(0,0,0,0.9)]">
                Ký ức của {data.ownerName}
              </p>

              <p className="mt-4 max-w-lg text-xs sm:text-sm font-normal leading-relaxed text-[#FFF8EC]/85 drop-shadow-[0_2px_12px_rgba(0,0,0,0.9)]">
                {data.introMessage}
              </p>
            </div>

            {/* Bottom Luminous CTA */}
            <div className="pointer-events-auto relative z-10 flex flex-col items-center gap-4">
              <motion.button
                type="button"
                onClick={handleStartLanternLake}
                whileHover={prefersReducedMotion ? undefined : { scale: 1.03 }}
                whileTap={prefersReducedMotion ? undefined : { scale: 0.97 }}
                transition={{ type: "spring", stiffness: 300, damping: 24 }}
                className="inline-flex cursor-pointer items-center gap-2.5 rounded-full border border-[#FFD166]/75 bg-gradient-to-r from-[#C88A2E]/35 via-[#FFD166]/24 to-[#C88A2E]/35 px-8 py-3.5 text-sm sm:text-base font-semibold tracking-wide text-[#FFF8EC] shadow-[0_0_36px_rgba(255,209,102,0.28)] backdrop-blur-xl hover:border-[#FFD166] hover:bg-[#FFD166]/28 transition-all"
              >
                <Flame
                  className="h-4 w-4 text-[#FFD166]"
                  aria-hidden="true"
                />
                <span>Thả đèn &amp; Bắt đầu</span>
              </motion.button>

              <p className="text-[11px] tracking-wide text-[#FFF8EC]/48">
                Vuốt nhẹ hoặc cuộn chuột để trôi qua dòng ký ức trên Hồ Gương
              </p>
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      {/* ================= MINIMAL HAIRLINE TOP BAR (hasEntered) ================= */}
      {hasEntered && (
        <header
          className={cn(
            "pointer-events-none fixed inset-x-0 z-50 px-5 sm:px-8",
            isPreview ? "top-14" : "top-0"
          )}
        >
          <div className="mx-auto flex h-14 sm:h-16 max-w-7xl items-center justify-between gap-4 border-b border-[#FFF8EC]/10">
            {/* Left: Quiet Editorial Chapter Indicator */}
            <div className="pointer-events-auto flex items-center gap-3 min-w-0 text-xs sm:text-sm">
              {era === "2027" ? (
                <span className="font-medium tracking-wide text-[#FFD166]">
                  Đêm Giao Thừa Đinh Mùi 2027
                </span>
              ) : isAtNyeSanctuary ? (
                <span className="font-medium tracking-wide text-[#FFD166]">
                  Đêm Giao Thừa
                </span>
              ) : (
                <>
                  <span className="font-mono text-xs tabular-nums text-[#FFD166]">
                    {formattedCounter}
                  </span>
                  <span aria-hidden="true" className="text-[#FFF8EC]/25">
                    •
                  </span>
                  <span className="truncate font-medium text-[#FFF8EC]/85">
                    {SEASON_DISPLAY[focusedSeason]}
                  </span>
                </>
              )}
            </div>

            {/* Right: Minimalist Text/Icon Controls */}
            <nav
              aria-label="Điều hướng triển lãm"
              className="pointer-events-auto flex shrink-0 items-center gap-3.5 sm:gap-5 text-xs font-medium text-[#FFF8EC]/80"
            >
              <button
                type="button"
                onClick={() => {
                  setAlbumVisibleCount(ALBUM_PAGE_SIZE);
                  setIsAlbumOpen(true);
                }}
                className="inline-flex cursor-pointer items-center gap-1.5 hover:text-[#FFD166] transition-colors"
              >
                <Images className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Album</span>
              </button>

              <Link
                href="/create"
                className="inline-flex items-center gap-1 rounded-full border border-[#FFD166]/35 bg-[#FFD166]/10 px-2.5 py-1 text-[11px] sm:text-xs sm:border-0 sm:bg-transparent sm:px-0 sm:py-0 text-[#FFD166] sm:text-[#FFF8EC]/80 hover:text-[#FFD166] transition-colors"
              >
                <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="sm:hidden">Tạo</span>
                <span className="hidden sm:inline">Tạo bản mới</span>
              </Link>

              {era === "2026" ? (
                <button
                  type="button"
                  onClick={() => handleGlideTo(0.96)}
                  className="inline-flex cursor-pointer items-center gap-1.5 text-[#FFD166] hover:text-[#FFF3C4] transition-colors"
                >
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Giao Thừa</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setFinaleCardVisible((prev) => !prev)}
                  className="inline-flex cursor-pointer items-center gap-1.5 text-[#FFD166] hover:text-[#FFF3C4] transition-colors"
                >
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{finaleCardVisible ? "Ẩn thiệp" : "Mở thiệp"}</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleToggleMute}
                aria-label={isMuted ? "Bật âm thanh" : "Tắt âm thanh"}
                aria-pressed={isMuted}
                className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-[#FFF8EC]/75 hover:bg-white/8 hover:text-[#FFD166] transition-colors"
              >
                {isMuted ? (
                  <VolumeX className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Volume2 className="h-4 w-4 text-[#FFD166]" aria-hidden="true" />
                )}
              </button>
            </nav>
          </div>
        </header>
      )}

      {/* ================= WHISPER-QUIET LOWER-THIRD EDITORIAL CAPTION (Era 2026, hidden whenever any modal/overlay is open) ================= */}
      <AnimatePresence mode="wait">
        {showFloatingCaption && focusedMoment && (
            <motion.div
              key={focusedMoment.id}
              initial={
                prefersReducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, y: 10 }
              }
              animate={{ opacity: 1, y: 0 }}
              exit={
                prefersReducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, y: -8 }
              }
              transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
              className="pointer-events-none fixed inset-x-5 bottom-16 sm:bottom-[4.5rem] z-30 flex flex-col items-center text-center"
            >
              <div className="max-w-xl space-y-1.5">
                <p className="text-sm sm:text-base font-normal leading-relaxed text-[#FFF8EC]/94 drop-shadow-[0_2px_14px_rgba(0,0,0,0.85)]">
                  {focusedMoment.caption ||
                    "Một khoảnh khắc lặng lẽ sáng giữa đêm hoa đăng 2026."}
                </p>

                <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] sm:text-xs text-[#FFD166]/78 drop-shadow-[0_1px_10px_rgba(0,0,0,0.85)]">
                  <span className="font-mono tabular-nums">
                    {formatVietnameseDate(focusedMoment.takenAt)}
                  </span>
                  {focusedMoment.sender && (
                    <>
                      <span aria-hidden="true" className="opacity-45">
                        —
                      </span>
                      <span className="font-medium text-[#FFF8EC]/78">
                        {focusedMoment.sender}
                      </span>
                    </>
                  )}
                </div>

                {!hasInteracted && (
                  <p className="pt-1 text-[11px] tracking-wide text-[#FFF8EC]/45">
                    Chạm ảnh để phóng to • Vuốt để trôi tiếp
                  </p>
                )}
              </div>
            </motion.div>
          )}
      </AnimatePresence>

      {/* ================= RAZOR-THIN 2PX GOLDEN PROGRESS THREAD (Bottom Edge, Era 2026) ================= */}
      {hasEntered && era === "2026" && (
        <div
          role="navigation"
          aria-label="Tiến độ hành trình trên Hồ Gương"
          className="pointer-events-auto fixed inset-x-5 sm:inset-x-10 bottom-4 sm:bottom-5 z-40 mx-auto max-w-2xl"
        >
          {/* 5 Delicate Glowing Waypoint Dots — 100% synced with Header active season */}
          <div className="mb-2 flex items-center justify-between gap-2">
            {waypointStops.map((wp, idx) => {
              const isActive = activeTimelineWaypoint === wp.id;

              return (
                <button
                  key={wp.id}
                  type="button"
                  onClick={() => handleGlideTo(wp.t)}
                  className={cn(
                    "group inline-flex cursor-pointer items-center gap-1.5 text-[11px] sm:text-xs font-medium transition-colors",
                    isActive
                      ? "text-[#FFD166]"
                      : "text-[#FFF8EC]/48 hover:text-[#FFF8EC]/85"
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "h-1.5 w-1.5 rounded-full transition-all",
                      isActive
                        ? "bg-[#FFD166] shadow-[0_0_10px_#FFD166] scale-125"
                        : "bg-[#FFF8EC]/30 group-hover:bg-[#FFD166]/70"
                    )}
                  />
                  <span>{WAYPOINT_LABELS[idx]?.label ?? wp.label}</span>
                </button>
              );
            })}
          </div>

          {/* 2px Golden Progress Thread */}
          <div className="relative h-[2px] w-full overflow-hidden rounded-full bg-[#FFF8EC]/14">
            <div
              className="h-full w-full origin-left bg-gradient-to-r from-[#C88A2E] via-[#FFD166] to-[#FFF3C4] shadow-[0_0_12px_rgba(255,209,102,0.65)]"
              style={{
                transform: `scaleX(${Math.max(0.015, displayProgress)})`,
                willChange: "transform",
              }}
            />
          </div>
        </div>
      )}

      {/* ================= TRẠM GIAO THỪA (progress >= 0.90, Era 2026) ================= */}
      <AnimatePresence>
        {showCountdownModal && (
          <motion.section
            key="lantern-nye-sanctuary"
            data-lake-panel="true"
            initial={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, y: 20, scale: 0.97 }
            }
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, y: 14, scale: 0.98 }
            }
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            aria-label="Trạm Giao Thừa Đinh Mùi 2027"
            className={cn(
              "pointer-events-none fixed inset-x-4 bottom-14 z-30 flex items-center justify-center",
              isPreview ? "top-28" : "top-16"
            )}
          >
            <div className="pointer-events-auto relative max-h-full w-full max-w-lg overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden rounded-[26px] border border-[#FFD166]/24 bg-[#0B0714]/82 p-4 sm:p-5 text-center text-[#FFF8EC] shadow-[0_28px_84px_rgba(0,0,0,0.65)] backdrop-blur-2xl space-y-3">
              <button
                type="button"
                onClick={() => setNyeDrawerDismissed(true)}
                aria-label="Ẩn bảng để ngắm Vầng Trống Đồng Ánh Sáng"
                className="absolute right-3.5 top-3.5 inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-[#FFF8EC]/55 hover:bg-white/10 hover:text-[#FFF8EC] transition-colors"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>

              {/* Header */}
              <div className="space-y-1 px-6">
                <p className="font-mono text-[10px] tracking-[0.24em] text-[#FFD166]/85">
                  ĐÊM GIAO THỪA ĐINH MÙI 2027
                </p>
                <h2 className="font-calligraphy text-3xl sm:text-4xl font-bold leading-tight text-[#FFD166]">
                  {isAfterNYE ? "Chào Xuân Đinh Mùi" : "Trước Giờ G"}
                </h2>
                <p className="text-xs text-[#FFF8EC]/70">
                  {stats.totalMoments} khoảnh khắc đã trôi qua mặt Hồ Gương
                  {stats.busiestMonthLabel && (
                    <>
                      {" • Rực rỡ nhất vào "}
                      <span className="whitespace-nowrap font-medium text-[#FFD166]/90">
                        {stats.busiestMonthLabel}
                      </span>
                    </>
                  )}
                </p>
              </div>

              {/* Countdown OR Post-NYE Button */}
              {isAfterNYE ? (
                <div className="space-y-3 py-1">
                  <p className="text-xs sm:text-sm text-[#FFF8EC]/80">
                    Bầu trời pháo hoa phản chiếu trên Hồ Gương và thiệp chúc từ{" "}
                    <strong className="text-[#FFD166]">{data.ownerName}</strong>{" "}
                    đã sẵn sàng.
                  </p>
                  <button
                    type="button"
                    onClick={() => triggerGoldenFlashTo2027(false)}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#FFD166] bg-gradient-to-r from-[#E63946] via-[#D94A38] to-[#FFB703] px-6 py-2.5 text-sm font-bold text-[#FFF8EC] shadow-[0_0_32px_rgba(255,209,102,0.35)] hover:brightness-110 transition-all"
                  >
                    <Sparkles className="h-4 w-4 text-[#FFF3C4]" aria-hidden="true" />
                    <span>Mở màn Pháo Hoa 2027</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <div
                    className="grid grid-cols-4 gap-2"
                    aria-label="Đồng hồ đếm ngược tới Giao thừa Đinh Mùi 2027"
                  >
                    {TIME_UNITS.map((unit) => {
                      const val = timeRemaining ? timeRemaining[unit.key] : null;
                      return (
                        <div
                          key={unit.key}
                          className="flex flex-col items-center justify-center rounded-xl border border-[#FFD166]/18 bg-white/[0.04] px-2 py-2.5"
                        >
                          <div className="font-mono text-2xl sm:text-3xl font-semibold tracking-tight text-[#FFD166] tabular-nums leading-none">
                            {val === null ? (
                              <span aria-hidden="true">--</span>
                            ) : (
                              <NumberFlow
                                value={val}
                                format={{
                                  minimumIntegerDigits: 2,
                                  useGrouping: false,
                                }}
                              />
                            )}
                          </div>
                          <span className="mt-1 text-[10px] font-medium text-[#FFF8EC]/58">
                            {unit.label}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                  <p className="font-mono text-[10px] text-[#FFF8EC]/48 tabular-nums">
                    00:00:00 Thứ Bảy, 06/02/2027 (UTC+7)
                  </p>
                </div>
              )}

              {/* Thả Đèn Ước Nguyện 2027 -> Launches real 3D Hero Wish Sky Lantern */}
              <form
                onSubmit={handleLaunchWishLantern}
                className="space-y-2 rounded-2xl border border-[#FFD166]/18 bg-white/[0.03] p-3 text-left"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold tracking-wide text-[#FFD166]">
                    Thả Đèn Ước Nguyện 2027
                  </span>
                  <span className="font-mono text-[10px] text-[#FFF8EC]/45 tabular-nums">
                    {wishText.length}/{MAX_WISH_LEN}
                  </span>
                </div>

                {/* Subtle quick-pick suggestions */}
                <div className="flex flex-wrap gap-1">
                  {wishPresets.slice(0, 3).map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setWishText(preset.slice(0, MAX_WISH_LEN))}
                      className={cn(
                        "cursor-pointer rounded-full border px-2.5 py-0.5 text-[11px] transition-colors",
                        wishText === preset
                          ? "border-[#FFD166] bg-[#FFD166]/20 text-[#FFD166]"
                          : "border-white/12 bg-white/5 text-[#FFF8EC]/72 hover:border-[#FFD166]/40 hover:text-[#FFF8EC]"
                      )}
                    >
                      {preset}
                    </button>
                  ))}
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    maxLength={MAX_WISH_LEN}
                    value={wishText}
                    onChange={(e) =>
                      setWishText(e.target.value.slice(0, MAX_WISH_LEN))
                    }
                    placeholder="Viết một điều ước ngắn cho năm Đinh Mùi..."
                    className="flex-1 rounded-xl border border-white/15 bg-[#07060D]/75 px-3 py-2 text-xs sm:text-sm text-[#FFF8EC] placeholder:text-[#FFF8EC]/40 focus:border-[#FFD166]/70 focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#FFD166]/60 bg-[#FFD166]/18 px-3.5 py-2 text-xs sm:text-sm font-semibold text-[#FFD166] hover:bg-[#FFD166] hover:text-[#120A1E] transition-colors"
                  >
                    <Send className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Thả đèn lên trời</span>
                  </button>
                </div>
              </form>

              {/* Sealed Wish Notice */}
              {!isAfterNYE && data.lockWishUntilNYE && (
                <div className="flex items-center justify-center gap-1.5 text-[11px] text-[#FFF8EC]/70">
                  <Lock className="h-3.5 w-3.5 shrink-0 text-[#FFD166]" aria-hidden="true" />
                  <span>
                    Lời chúc của {data.ownerName} được niêm phong tới đúng 00:00
                    06/02/2027.
                  </span>
                </div>
              )}

              {/* Bottom Actions: Push Subscribe + 5s Preview */}
              {!isAfterNYE && (
                <div className="grid grid-cols-1 sm:grid-cols-2 items-stretch gap-2.5">
                  <PushSubscribeButton
                    recapSlug={slug}
                    className="w-full justify-center"
                  />

                  <button
                    type="button"
                    onClick={handleStartTestCountdown}
                    disabled={isTestCountdown}
                    className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#FFD166]/70 bg-gradient-to-r from-[#C1121F] via-[#E63946] to-[#FF8C42] px-4 py-2.5 sm:py-3 text-xs sm:text-sm font-bold text-[#FFF8EC] shadow-[0_8px_28px_rgba(230,57,70,0.35)] hover:brightness-110 transition-all disabled:opacity-60"
                  >
                    <Sparkles className="h-4 w-4 shrink-0 text-[#FFD166]" aria-hidden="true" />
                    <span>Xem trước 5s Giao Thừa</span>
                  </button>
                </div>
              )}
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      {/* Restore Trạm Giao Thừa pill if user hid it to admire the Golden Sun-Ring */}
      {isAtNyeSanctuary && nyeDrawerDismissed && (
        <button
          type="button"
          onClick={() => setNyeDrawerDismissed(false)}
          className="pointer-events-auto fixed bottom-16 left-1/2 z-30 -translate-x-1/2 inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#FFD166]/45 bg-[#0B0714]/80 px-5 py-2 text-xs font-semibold text-[#FFD166] backdrop-blur-xl hover:bg-[#170F29]"
        >
          <Flame className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Mở Trạm Giao Thừa &amp; Thả Đèn</span>
        </button>
      )}

      {/* ================= ERA 2027 ACCENT FIREWORKS-JS LAYER (z-10) ================= */}
      {hasEntered && era === "2027" && (
        <div
          ref={fireworksHostRef}
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-10"
        />
      )}

      {/* ================= ERA 2027 GRAND FINALE GREETING CARD (z-30) ================= */}
      {hasEntered && era === "2027" && (
        <div
          className={cn(
            "pointer-events-none fixed inset-0 z-30 flex flex-col items-center overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden px-4 pb-3",
            isPreview ? "pt-28" : "pt-16",
            !finaleCardVisible && "justify-between"
          )}
        >
          <div
            className={cn(
              "flex w-full max-w-lg flex-col items-center gap-2.5",
              finaleCardVisible ? "my-auto" : "h-full justify-between"
            )}
          >
            {/* Test Mode Top Floating Pill */}
            {isTestMode && (
              <motion.div
                initial={prefersReducedMotion ? false : { y: -10, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                className="pointer-events-auto inline-flex items-center gap-2.5 rounded-full border border-[#FFD166]/40 bg-[#0B0714]/84 px-3.5 py-1 text-[11px] text-[#FFF8EC] shadow-[0_4px_16px_rgba(0,0,0,0.5)] backdrop-blur-xl"
              >
                <span className="font-medium text-[#FFD166]">
                  Xem trước đêm Giao Thừa
                </span>
                <button
                  type="button"
                  onClick={handleExitTestMode}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-[#FFD166] px-2.5 py-0.5 text-[11px] font-bold text-[#120A1E] hover:bg-[#FFF3C4] transition-colors"
                >
                  <ArrowLeft className="h-3 w-3" aria-hidden="true" />
                  <span>Quay lại</span>
                </button>
              </motion.div>
            )}

            {/* Center 3D-Tilt Greeting Card */}
            <AnimatePresence>
              {finaleCardVisible && (
                <motion.main
                  key="lantern-2027-card"
                  initial={
                    prefersReducedMotion
                      ? { opacity: 0 }
                      : { opacity: 0, y: 14, scale: 0.97 }
                  }
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={
                    prefersReducedMotion
                      ? { opacity: 0 }
                      : { opacity: 0, y: 10, scale: 0.97 }
                  }
                  transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                  className="flex w-full flex-col items-center gap-2.5"
                >
                  {/* High-contrast Heading Lockup over Fireworks */}
                  <div className="rounded-2xl border border-[#FFD166]/18 bg-[#07060D]/64 px-5 py-1.5 text-center shadow-[0_8px_24px_rgba(0,0,0,0.55)] backdrop-blur-md select-none">
                    <p className="font-mono text-[10px] sm:text-[11px] tracking-[0.24em] text-[#FFD166]/95 leading-tight">
                      BÍNH NGỌ 2026 → ĐINH MÙI 2027
                    </p>
                    <h1 className="mt-0.5 font-calligraphy text-3xl sm:text-4xl font-bold leading-tight text-[#FFD166] drop-shadow-[0_2px_12px_rgba(0,0,0,0.9)]">
                      Chúc Mừng Năm Mới
                    </h1>
                  </div>

                  {/* 3D-Tilt Card */}
                  <div
                    className="pointer-events-auto w-full"
                    style={{ perspective: "1200px" }}
                  >
                    <motion.article
                      onPointerMove={handleCardPointerMove}
                      onPointerLeave={handleCardPointerLeave}
                      animate={{
                        rotateX: cardTilt.rx,
                        rotateY: cardTilt.ry,
                      }}
                      transition={{ type: "spring", stiffness: 220, damping: 24 }}
                      style={{ transformStyle: "preserve-3d" }}
                      className={cn(
                        `frame-${activeFrame}`,
                        "relative w-full overflow-hidden rounded-[22px] p-5 sm:p-6 text-center transition-colors duration-300"
                      )}
                    >
                      {!prefersReducedMotion && (
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 opacity-55"
                          style={{
                            background: `radial-gradient(circle at ${cardTilt.gx}% ${cardTilt.gy}%, rgba(255,255,255,0.18), transparent 55%)`,
                          }}
                        />
                      )}

                      <div className="relative z-10">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={cn(
                              "text-[11px] sm:text-xs font-semibold tracking-wide",
                              isDarkFrame
                                ? "text-[#FFD166]"
                                : isCeramicFrame
                                  ? "text-[#1D4E89]"
                                  : "text-[#C1121F]"
                            )}
                          >
                            Thiệp Xuân Hồ Gương
                          </span>

                          {/* Red Seal Stamp */}
                          <div
                            className={cn(
                              "inline-flex flex-col items-center justify-center rounded-md border-2 px-2 py-0.5 font-mono text-[9px] font-extrabold uppercase tracking-wider leading-tight -rotate-3 select-none",
                              isDarkFrame
                                ? "border-[#FFD166] bg-[#C1121F] text-[#FFD166]"
                                : "border-[#C1121F] bg-[#C1121F]/10 text-[#C1121F]"
                            )}
                          >
                            <span>Đinh Mùi</span>
                            <span>2027</span>
                          </div>
                        </div>

                        {/* Compact Calligraphy Seal */}
                        <div className="my-2 flex justify-center">
                          <div
                            className={cn(
                              "flex h-14 w-14 items-center justify-center rounded-full border border-dashed",
                              isDarkFrame
                                ? "border-[#FFD166]/65 bg-[#FFD166]/12"
                                : isCeramicFrame
                                  ? "border-[#1D4E89]/40 bg-[#1D4E89]/5"
                                  : "border-[#C1121F]/40 bg-[#FFB703]/15"
                            )}
                          >
                            <span
                              className={cn(
                                "font-calligraphy text-3xl sm:text-4xl font-bold leading-none select-none",
                                isDarkFrame
                                  ? "text-[#FFD166]"
                                  : isCeramicFrame
                                    ? "text-[#1D4E89]"
                                    : "text-[#C1121F]"
                              )}
                            >
                              {data.calligraphyWord}
                            </span>
                          </div>
                        </div>

                        {wishIsSealed ? (
                          <div
                            className={cn(
                              "mx-auto max-w-md rounded-xl border border-dashed p-3 space-y-1.5",
                              isDarkFrame
                                ? "border-[#FFD166]/55 bg-black/25 text-[#FFF6DC]"
                                : "border-[#C1121F]/40 bg-white/75 text-[#231F20]"
                            )}
                          >
                            <div className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[#C1121F] text-[#FFFBF0]">
                              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                            </div>
                            <p className="font-display text-xs sm:text-sm font-bold leading-snug">
                              Lời chúc thật sẽ mở khóa đúng 00:00 Giao thừa
                              06/02/2027.
                            </p>
                          </div>
                        ) : (
                          <div className="mx-auto max-w-md space-y-1.5">
                            <p className="whitespace-pre-line text-xs sm:text-[13px] font-medium leading-relaxed">
                              {data.newYearWish}
                            </p>
                            <p
                              className={cn(
                                "font-display text-xs sm:text-sm font-bold",
                                isDarkFrame
                                  ? "text-[#FFD166]"
                                  : isCeramicFrame
                                    ? "text-[#1D4E89]"
                                    : "text-[#C1121F]"
                              )}
                            >
                              — {data.ownerName} —
                            </p>
                          </div>
                        )}

                        {launchedWish && (
                          <div className="mt-2.5 flex justify-center">
                            <span
                              className={cn(
                                "inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 text-[11px] font-medium max-w-full",
                                isDarkFrame
                                  ? "border-[#FFD166]/45 bg-[#FFD166]/12 text-[#FFD166]"
                                  : isCeramicFrame
                                    ? "border-[#1D4E89]/30 bg-[#1D4E89]/8 text-[#16325B]"
                                    : "border-[#C1121F]/30 bg-[#FFB703]/16 text-[#231F20]"
                              )}
                            >
                              <span aria-hidden="true">🏮</span>
                              <span className="truncate">
                                Đèn ước nguyện: “{launchedWish}”
                              </span>
                            </span>
                          </div>
                        )}
                      </div>
                    </motion.article>
                  </div>

                  {/* 4-Frame Switcher (all 4 frames directly selectable!) */}
                  <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 rounded-full border border-[#FFD166]/24 bg-[#0B0714]/80 px-2.5 py-1.5 backdrop-blur-xl">
                    {FRAME_OPTIONS.map((frame) => {
                      const isSelected = activeFrame === frame.id;
                      return (
                        <button
                          key={frame.id}
                          type="button"
                          onClick={() => {
                            setActiveFrame(frame.id);
                            audioManager.playSfx("phach-flip");
                          }}
                          aria-pressed={isSelected}
                          className={cn(
                            "inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-all",
                            isSelected
                              ? "border-[#FFD166] bg-[#FFD166] text-[#120A1E]"
                              : "border-white/15 bg-white/5 text-[#FFF8EC]/82 hover:border-[#FFD166]/55"
                          )}
                        >
                          <span
                            className="h-2.5 w-2.5 rounded-full border shrink-0"
                            style={{
                              backgroundColor: frame.swatchBg,
                              borderColor: frame.swatchBorder,
                            }}
                            aria-hidden="true"
                          />
                          <span>{frame.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Finale Actions */}
                  <div className="pointer-events-auto grid w-full grid-cols-1 sm:grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => setIsLuckyDrawOpen(true)}
                      className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-full bg-[#FFD166] px-3.5 py-2.5 text-xs sm:text-[13px] font-bold text-[#120A1E] shadow-[0_8px_24px_rgba(255,209,102,0.3)] hover:bg-[#FFF3C4] transition-colors"
                    >
                      <Wand2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>Bói Kiều Đinh Mùi</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleShareCard}
                      className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-full border border-[#FFD166]/45 bg-[#120A22]/84 px-3.5 py-2.5 text-xs sm:text-[13px] font-semibold text-[#FFF8EC] backdrop-blur-xl hover:bg-[#1E1336] transition-colors"
                    >
                      <Share2
                        className="h-3.5 w-3.5 shrink-0 text-[#FFD166]"
                        aria-hidden="true"
                      />
                      <span>Chia sẻ</span>
                    </button>

                    <Link
                      href="/create"
                      className="inline-flex items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-[#C1121F] to-[#E63946] px-3.5 py-2.5 text-xs sm:text-[13px] font-bold text-[#FFF8EC] shadow-[0_8px_22px_rgba(193,18,31,0.35)] hover:brightness-110 transition-all text-center"
                    >
                      <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>Tạo bản của bạn</span>
                    </Link>
                  </div>
                </motion.main>
              )}
            </AnimatePresence>

            <p className="select-none text-[11px] tracking-wide text-[#FFF8EC]/62 drop-shadow-[0_1px_6px_rgba(0,0,0,0.85)]">
              Chạm vào bầu trời đêm để bắn thêm pháo hoa soi bóng Hồ Gương
            </p>
          </div>
        </div>
      )}

      {/* ================= HUSHED HEARTBEAT CLIMAX COUNTDOWN (1..10s / 1..5s) ================= */}
      <AnimatePresence>
        {climaxSecond !== null && (
          <motion.div
            key="lantern-climax-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            role="status"
            aria-live="assertive"
            className="pointer-events-auto fixed inset-0 z-[65] flex flex-col items-center justify-center bg-[#07060D]/88 p-6 text-center backdrop-blur-md select-none"
          >
            <p className="font-mono text-xs sm:text-sm tracking-[0.28em] text-[#FFD166]/85">
              {isTestCountdown
                ? "CHUẨN BỊ ĐÓN GIAO THỪA 2027"
                : "ĐẾM NGƯỢC GIAO THỪA ĐINH MÙI 2027"}
            </p>

            <div className="my-5 flex h-44 sm:h-56 items-center justify-center">
              <AnimatePresence mode="popLayout">
                <motion.span
                  key={climaxSecond}
                  initial={
                    prefersReducedMotion
                      ? { opacity: 0 }
                      : { scale: 0.55, opacity: 0 }
                  }
                  animate={
                    prefersReducedMotion
                      ? { opacity: 1 }
                      : { scale: 1, opacity: 1 }
                  }
                  exit={
                    prefersReducedMotion
                      ? { opacity: 0 }
                      : { scale: 1.35, opacity: 0 }
                  }
                  transition={{ type: "spring", stiffness: 320, damping: 22 }}
                  className="font-mono text-[8.5rem] sm:text-[11.5rem] font-bold leading-none text-[#FFD166] tabular-nums drop-shadow-[0_0_42px_rgba(255,209,102,0.55)]"
                >
                  {climaxSecond}
                </motion.span>
              </AnimatePresence>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ================= GOLDEN FLASH TRANSITION ================= */}
      <AnimatePresence>
        {isGoldenFlashing && (
          <motion.div
            key="lantern-golden-flash"
            initial={{ opacity: 0 }}
            animate={
              prefersReducedMotion
                ? { opacity: [0, 0.85, 0] }
                : { opacity: [0, 0.96, 0.85, 0] }
            }
            exit={{ opacity: 0 }}
            transition={{ duration: 0.76, ease: "easeInOut" }}
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 z-[80] bg-[radial-gradient(circle_at_center,#FFFBF0_0%,#FFD166_45%,#9E2A2B_82%,#07060D_100%)]"
          />
        )}
      </AnimatePresence>

      {/* ================= DARK-VELVET PAGINATED ALBUM MODAL ================= */}
      <AnimatePresence>
        {isAlbumOpen && (
          <motion.div
            key="lantern-album-modal"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={(e) => {
              if (e.target === e.currentTarget) setIsAlbumOpen(false);
            }}
            role="dialog"
            aria-modal="true"
            aria-label="Album Đêm Hội Hoa Đăng"
            className="pointer-events-auto fixed inset-0 z-[68] flex justify-end bg-[#07060D]/70 backdrop-blur-md"
          >
            <motion.aside
              data-lake-panel="true"
              initial={prefersReducedMotion ? { opacity: 0 } : { x: "100%" }}
              animate={{ opacity: 1, x: 0 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { x: "100%" }}
              transition={{ type: "spring", stiffness: 300, damping: 32 }}
              className="flex h-full w-full max-w-lg flex-col border-l border-[#FFD166]/20 bg-[#0B0714]/96 text-[#FFF8EC] shadow-[0_0_64px_rgba(0,0,0,0.75)] backdrop-blur-2xl"
            >
              <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
                <div>
                  <h2 className="font-display text-lg sm:text-xl font-bold text-[#FFD166]">
                    {`Triển lãm ký ức (${allMoments.length} ảnh)`}
                  </h2>
                  <p className="text-xs text-[#FFF8EC]/58">
                    Chọn ảnh để trôi đến ngay trên Hồ Gương hoặc mở Slideshow
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsAlbumOpen(false)}
                  aria-label="Đóng Album"
                  className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-white/65 hover:bg-white/10 hover:text-white transition-colors"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              {/* Season Filters + Slideshow Button */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-5 py-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setAlbumSeasonFilter("all");
                      setAlbumVisibleCount(ALBUM_PAGE_SIZE);
                    }}
                    className={cn(
                      "cursor-pointer rounded-full px-3 py-1 text-xs font-medium transition-colors",
                      albumSeasonFilter === "all"
                        ? "bg-[#FFD166] text-[#120A1E] font-bold"
                        : "bg-white/6 text-[#FFF8EC]/70 hover:bg-white/12"
                    )}
                  >
                    {`Tất cả (${allMoments.length})`}
                  </button>
                  {data.chapters.map((ch) => (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => {
                        setAlbumSeasonFilter(ch.id);
                        setAlbumVisibleCount(ALBUM_PAGE_SIZE);
                      }}
                      className={cn(
                        "cursor-pointer rounded-full px-3 py-1 text-xs font-medium transition-colors",
                        albumSeasonFilter === ch.id
                          ? "bg-[#E63946] text-[#FFF8EC] font-bold"
                          : "bg-white/6 text-[#FFF8EC]/70 hover:bg-white/12"
                      )}
                    >
                      {`${SEASON_DISPLAY[ch.id].replace("Mùa ", "")} (${ch.moments.length})`}
                    </button>
                  ))}
                </div>

                {allMoments.length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      const first = filteredAlbumMoments[0] ?? allMoments[0];
                      setIsAlbumOpen(false);
                      if (first) {
                        setInspectorStartSlideshow(true);
                        setInspectedMoment(first);
                      }
                    }}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#FFD166]/60 bg-[#FFD166]/15 px-3 py-1 text-xs font-semibold text-[#FFD166] hover:bg-[#FFD166] hover:text-[#120A1E] transition-colors"
                  >
                    <Play className="h-3 w-3 fill-current" aria-hidden="true" />
                    <span>Slideshow</span>
                  </button>
                )}
              </div>

              {/* Paginated Grid */}
              <div className="flex-1 overflow-y-auto p-5">
                {visibleAlbumMoments.length === 0 ? (
                  <div className="py-12 text-center text-sm text-[#FFF8EC]/55">
                    Mùa này chưa có khoảnh khắc nào.
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-3 gap-2.5">
                      {visibleAlbumMoments.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            setIsAlbumOpen(false);
                            handleJumpToMoment(m, true);
                          }}
                          className="group relative aspect-square cursor-pointer overflow-hidden rounded-xl border border-[#FFD166]/18 bg-white/5 text-left focus-visible:outline-2 focus-visible:outline-[#FFD166]"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={m.imageUrl}
                            alt={m.caption || "Ảnh kỷ niệm"}
                            loading="lazy"
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                          />
                          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent p-1.5">
                            <span className="block truncate font-mono text-[10px] text-[#FFF3C4]">
                              {formatVietnameseDate(m.takenAt)
                                .split("•")[0]
                                ?.trim()}
                            </span>
                          </div>
                        </button>
                      ))}
                    </div>

                    {filteredAlbumMoments.length > visibleAlbumMoments.length && (
                      <div className="mt-5 flex justify-center">
                        <button
                          type="button"
                          onClick={() =>
                            setAlbumVisibleCount((prev) => prev + ALBUM_PAGE_SIZE)
                          }
                          className="cursor-pointer rounded-full border border-[#FFD166]/35 bg-white/6 px-5 py-2 text-xs font-semibold text-[#FFD166] hover:bg-white/12 transition-colors"
                        >
                          Xem thêm ảnh (còn{" "}
                          {filteredAlbumMoments.length -
                            visibleAlbumMoments.length}{" "}
                          khoảnh khắc)
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ================= STATUS TOAST ================= */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            key="lantern-toast"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            role="status"
            aria-live="polite"
            className="pointer-events-auto fixed bottom-16 left-1/2 z-[75] -translate-x-1/2 inline-flex items-center gap-2 rounded-full border border-[#FFD166]/45 bg-[#0B0714]/92 px-5 py-2.5 text-xs sm:text-sm font-medium text-[#FFF8EC] shadow-[0_12px_36px_rgba(0,0,0,0.65)] backdrop-blur-xl max-w-[92vw]"
          >
            <Check
              className="h-4 w-4 shrink-0 text-[#FFD166]"
              aria-hidden="true"
            />
            <span className="truncate">{toastMessage}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ================= PHOTO INSPECTOR & SLIDESHOW MODAL ================= */}
      <PhotoInspectorModal
        moment={inspectedMoment}
        allMoments={allMoments}
        stats={stats}
        enableTrend2026={data.enableTrend2026}
        isHiddenEggCollected={hasHiddenEgg}
        initialSlideshow={inspectorStartSlideshow}
        onCollectHiddenEgg={handleCollectHiddenEgg}
        onSelectMoment={(next) => {
          setInspectedMoment(next);
          handleJumpToMoment(next, false);
        }}
        onClose={() => {
          setInspectedMoment(null);
          setInspectorStartSlideshow(false);
        }}
      />

      {/* ================= LUCKY DRAW MODAL (Bói Kiều Đinh Mùi) ================= */}
      <LuckyDrawModal
        open={isLuckyDrawOpen}
        onClose={() => setIsLuckyDrawOpen(false)}
        enableTrend2026={data.enableTrend2026}
        hasHiddenEgg={hasHiddenEgg}
      />
    </div>
  );
}
