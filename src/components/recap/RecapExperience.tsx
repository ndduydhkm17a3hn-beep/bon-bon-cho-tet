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
import Lenis from "lenis";
import confetti from "canvas-confetti";
import { Fireworks } from "fireworks-js";
import NumberFlow from "@number-flow/react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Car,
  Check,
  Compass,
  Eye,
  FastForward,
  Images,
  Lock,
  Megaphone,
  Plus,
  Share2,
  Sparkles,
  Volume2,
  VolumeX,
  Wand2,
  X,
} from "lucide-react";
import type {
  CardFrame,
  Moment,
  OutfitType,
  RecapData,
  SeasonId,
  VehicleType,
} from "@/types/recap";
import {
  computeRecapStats,
  formatVietnameseDate,
  getSeasonConfig,
  getTimeRemainingToNYE,
  type TimeRemaining,
} from "@/lib/lunar-seasons";
import {
  ALL_COLLECTIBLES,
  ROAD_COLLECTIBLES,
  getCollectibleById,
  type CollectibleId,
  type CulturalCollectible,
} from "@/data/cultural-collectibles";
import { audioManager } from "@/lib/audio-manager";
import {
  SEASON_STOPS,
  getSeasonAtProgress,
} from "@/components/recap/three/roadCurve";
import {
  ARCHETYPE_OPTIONS,
  STORY_ACTS,
  getArchetypeOption,
  type JourneyArchetype,
} from "@/data/story-acts";
import { StoryBeatOverlay } from "@/components/recap/StoryBeatOverlay";
import { CulturalTrunk } from "@/components/recap/CulturalTrunk";
import { ManifestStation } from "@/components/recap/ManifestStation";
import { LuckyDrawModal } from "@/components/recap/LuckyDrawModal";
import { PhotoInspectorModal } from "@/components/recap/PhotoInspectorModal";
import { PushSubscribeButton } from "@/components/pwa/PushSubscribeButton";
import { cn } from "@/lib/utils";

const TetWorldCanvas = dynamic(
  () =>
    import("@/components/recap/three/TetWorldCanvas").then(
      (mod) => mod.TetWorldCanvas
    ),
  {
    ssr: false,
    loading: () => (
      <div
        aria-hidden="true"
        className="fixed inset-0 z-0 bg-gradient-to-b from-[#FFEED8] via-[#FFF6E8] to-[#FFFBF0]"
      />
    ),
  }
);

export interface RecapExperienceProps {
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

function findScrollParent(el: HTMLElement | null): HTMLElement | null {
  let node = el?.parentElement ?? null;
  while (node && node !== document.body && node !== document.documentElement) {
    const style = window.getComputedStyle(node);
    const overflowY = style.overflowY;
    if (
      (overflowY === "auto" || overflowY === "scroll") &&
      node.scrollHeight > node.clientHeight
    ) {
      return node;
    }
    node = node.parentElement;
  }
  return null;
}

interface WaypointItem {
  id: SeasonId | "plaza";
  label: string;
  shortLabel: string;
  t: number;
  rangeStart: number;
  rangeEnd: number;
}

const JOURNEY_WAYPOINTS: readonly WaypointItem[] = [
  {
    id: "xuan",
    label: "Hồi I • Bắc Bộ",
    shortLabel: "Hồi I",
    t: (SEASON_STOPS.xuan.center - 0.02) / 0.96,
    rangeStart: 0,
    rangeEnd: SEASON_STOPS.xuan.end,
  },
  {
    id: "ha",
    label: "Hồi II • Xuống Biển",
    shortLabel: "Hồi II",
    t: (SEASON_STOPS.ha.center - 0.02) / 0.96,
    rangeStart: SEASON_STOPS.ha.start,
    rangeEnd: SEASON_STOPS.ha.end,
  },
  {
    id: "thu",
    label: "Hồi III • Lên Non",
    shortLabel: "Hồi III",
    t: (SEASON_STOPS.thu.center - 0.02) / 0.96,
    rangeStart: SEASON_STOPS.thu.start,
    rangeEnd: SEASON_STOPS.thu.end,
  },
  {
    id: "dong",
    label: "Hồi IV • Quy Hội",
    shortLabel: "Hồi IV",
    t: (SEASON_STOPS.dong.center - 0.02) / 0.96,
    rangeStart: SEASON_STOPS.dong.start,
    rangeEnd: 0.87,
  },
  {
    id: "plaza",
    label: "Giao thừa",
    shortLabel: "00:00",
    t: 0.98,
    rangeStart: 0.87,
    rangeEnd: 1.01,
  },
] as const;

const VEHICLE_OPTIONS: readonly { id: VehicleType; label: string }[] = [
  { id: "xe-may", label: "Xe máy chở đào" },
  { id: "o-to", label: "Ô tô chở quất" },
] as const;

const OUTFIT_OPTIONS: readonly { id: OutfitType; label: string }[] = [
  { id: "ao-dai", label: "Áo dài" },
  { id: "co-phuc", label: "Nhật Bình" },
  { id: "ao-ba-ba", label: "Áo bà ba" },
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
  { id: "nang-som", label: "Nắng Sớm", swatchBg: "#FFF4DA", swatchBorder: "#E63946" },
  { id: "son-mai", label: "Sơn Mài", swatchBg: "#5C0C12", swatchBorder: "#FFD166" },
  { id: "gom-men-lam", label: "Gốm Men Lam", swatchBg: "#F9FAFB", swatchBorder: "#1D4E89" },
  { id: "tho-cam", label: "Thổ Cẩm", swatchBg: "#C1121F", swatchBorder: "#1B998B" },
] as const;

const FINALE_CONFETTI_COLORS = [
  "#FF4D5A",
  "#FFD166",
  "#FF8C42",
  "#2EC4B6",
  "#FFFBF0",
];

const ALBUM_PAGE_SIZE = 24;

export function RecapExperience({
  data,
  slug = "home",
  isPreview = false,
}: RecapExperienceProps) {
  const prefersReducedMotion = useReducedMotion();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const lenisRef = useRef<Lenis | null>(null);
  const fireworksHostRef = useRef<HTMLDivElement | null>(null);

  // High-frequency mutable refs consumed directly by Three.js useFrame (0 re-renders)
  const progressRef = useRef<number>(0.02);
  const velocityRef = useRef<number>(0);

  const stats = useMemo(() => computeRecapStats(data), [data]);
  const allMoments = useMemo(
    () => data.chapters.flatMap((chapter) => chapter.moments),
    [data.chapters]
  );

  // Live 3D vehicle, outfit & mythic story archetype
  const [activeVehicle, setActiveVehicle] = useState<VehicleType>(data.vehicle);
  const [activeOutfit, setActiveOutfit] = useState<OutfitType>(data.outfit);
  const [archetype, setArchetype] = useState<JourneyArchetype>("lac-long");
  const [honkCount, setHonkCount] = useState<number>(0);

  // Experience lifecycle state
  const [hasEntered, setHasEntered] = useState<boolean>(isPreview);
  const [era, setEra] = useState<"2026" | "2027">("2026");
  const [isTestMode, setIsTestMode] = useState<boolean>(false);
  const [isGoldenFlashing, setIsGoldenFlashing] = useState<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(false);

  // Throttled HUD progress/season state
  const [displayProgress, setDisplayProgress] = useState<number>(0);
  const [activeSeason, setActiveSeason] = useState<SeasonId>("xuan");
  const [plazaCardDismissed, setPlazaCardDismissed] = useState<boolean>(false);

  // Cultural Trunk state (persisted in sessionStorage under tet-trunk-${slug})
  const [collectedIds, setCollectedIds] = useState<CollectibleId[]>([]);
  const [recentToast, setRecentToast] = useState<CulturalCollectible | null>(
    null
  );
  const collectedIdsRef = useRef<CollectibleId[]>([]);

  // Photo Inspector & Paginated Album Drawer state
  const [inspectedMoment, setInspectedMoment] = useState<Moment | null>(null);
  const [isAlbumOpen, setIsAlbumOpen] = useState<boolean>(false);
  const [albumSeasonFilter, setAlbumSeasonFilter] = useState<SeasonId | "all">(
    "all"
  );
  const [albumVisibleCount, setAlbumVisibleCount] =
    useState<number>(ALBUM_PAGE_SIZE);

  // Manifest & NYE Countdown state
  const [manifestText, setManifestText] = useState<string>("");
  const [timeRemaining, setTimeRemaining] = useState<TimeRemaining | null>(
    null
  );
  const [isTestCountdown, setIsTestCountdown] = useState<boolean>(false);
  const [testSecondsLeft, setTestSecondsLeft] = useState<number | null>(null);

  // 2027 Finale state: 3D fireworks click burst, 3D-tilt greeting card, frame switcher, lucky draw
  const [burstRequest, setBurstRequest] = useState<{
    id: number;
    x: number;
    y: number;
  } | null>(null);
  const [activeFrame, setActiveFrame] = useState<CardFrame>(data.cardFrame);
  const [cardTilt, setCardTilt] = useState<{
    rx: number;
    ry: number;
    gx: number;
    gy: number;
  }>({ rx: 0, ry: 0, gx: 50, gy: 50 });
  const [showLaunchedManifest, setShowLaunchedManifest] =
    useState<boolean>(false);
  const [shareToast, setShareToast] = useState<string | null>(null);
  const [lockedHintPulse, setLockedHintPulse] = useState<boolean>(false);
  const [isLuckyDrawOpen, setIsLuckyDrawOpen] = useState<boolean>(false);

  // Timer & lifecycle refs
  const wasBeforeNyeRef = useRef<boolean | null>(null);
  const eraRef = useRef<"2026" | "2027">("2026");
  const lastClimaxTickRef = useRef<number | null>(null);
  const burstIdRef = useRef<number>(0);
  const toastTimerRef = useRef<number | null>(null);
  const testIntervalRef = useRef<number | null>(null);
  const flashSwitchTimerRef = useRef<number | null>(null);
  const flashEndTimerRef = useRef<number | null>(null);
  const manifestFloatTimerRef = useRef<number | null>(null);
  const shareTimerRef = useRef<number | null>(null);
  const lockedPulseTimerRef = useRef<number | null>(null);
  const exitTestScrollTimerRef = useRef<number | null>(null);
  const velocityDecayTimerRef = useRef<number | null>(null);
  const finaleConfettiTimersRef = useRef<number[]>([]);

  // Sync props when edited live in /create preview
  useEffect(() => {
    setActiveVehicle(data.vehicle);
    setActiveOutfit(data.outfit);
    setActiveFrame(data.cardFrame);
  }, [data.vehicle, data.outfit, data.cardFrame]);

  useEffect(() => {
    eraRef.current = era;
  }, [era]);

  useEffect(() => {
    collectedIdsRef.current = collectedIds;
  }, [collectedIds]);

  // 1. Sync document.documentElement.dataset.era + guaranteed cleanup on unmount
  useEffect(() => {
    document.documentElement.dataset.era = era;
  }, [era]);

  useEffect(() => {
    return () => {
      document.documentElement.dataset.era = "2026";
      if (eraRef.current === "2027") {
        audioManager.revertTo2026();
      }
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      if (testIntervalRef.current !== null)
        window.clearInterval(testIntervalRef.current);
      if (flashSwitchTimerRef.current !== null)
        window.clearTimeout(flashSwitchTimerRef.current);
      if (flashEndTimerRef.current !== null)
        window.clearTimeout(flashEndTimerRef.current);
      if (manifestFloatTimerRef.current !== null)
        window.clearTimeout(manifestFloatTimerRef.current);
      if (shareTimerRef.current !== null) window.clearTimeout(shareTimerRef.current);
      if (lockedPulseTimerRef.current !== null)
        window.clearTimeout(lockedPulseTimerRef.current);
      if (exitTestScrollTimerRef.current !== null)
        window.clearTimeout(exitTestScrollTimerRef.current);
      if (velocityDecayTimerRef.current !== null)
        window.clearTimeout(velocityDecayTimerRef.current);
      finaleConfettiTimersRef.current.forEach((t) => window.clearTimeout(t));
    };
  }, []);

  // 2. Subscribe to audioManager mute state
  useEffect(() => {
    setIsMuted(audioManager.getIsMuted());
    return audioManager.subscribe(setIsMuted);
  }, []);

  // 2b. Fullscreen fireworks-js canvas layer during Era 2027 (strict fw.stop(true) cleanup)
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
      opacity: 0.55,
      acceleration: 1.03,
      friction: 0.97,
      gravity: 1.45,
      particles: isMobileViewport ? 56 : 96,
      traceLength: 3,
      traceSpeed: 9,
      explosion: isMobileViewport ? 5 : 7,
      intensity: isMobileViewport ? 22 : 38,
      flickering: 45,
      lineStyle: "round",
      hue: { min: 0, max: 360 },
      delay: {
        min: isMobileViewport ? 28 : 16,
        max: isMobileViewport ? 54 : 34,
      },
      rocketsPoint: { min: 15, max: 85 },
      lineWidth: {
        explosion: { min: 1.4, max: 3.4 },
        trace: { min: 1, max: 2.2 },
      },
      brightness: { min: 60, max: 92 },
      decay: { min: 0.014, max: 0.028 },
      mouse: { click: false, move: false, max: 1 },
    });

    fw.start();

    return () => {
      fw.stop(true);
    };
  }, [hasEntered, era]);

  // 3. Hydrate Cultural Trunk from sessionStorage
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
      // Ignore private/unavailable sessionStorage
    }
  }, [slug]);

  // 4. Golden Flash Transition -> Era 2027 Finale (with 3D Fireworks + 2027 Audio + Confetti)
  const triggerGoldenFlashTo2027 = useCallback(
    (nextIsTestMode: boolean) => {
      if (flashSwitchTimerRef.current !== null) {
        window.clearTimeout(flashSwitchTimerRef.current);
      }
      if (flashEndTimerRef.current !== null) {
        window.clearTimeout(flashEndTimerRef.current);
      }
      finaleConfettiTimersRef.current.forEach((t) => window.clearTimeout(t));
      finaleConfettiTimersRef.current = [];

      setIsGoldenFlashing(true);

      flashSwitchTimerRef.current = window.setTimeout(() => {
        setInspectedMoment(null);
        setIsAlbumOpen(false);
        setIsTestMode(nextIsTestMode);
        setEra("2027");
        progressRef.current = 0.98;
        velocityRef.current = 0;

        audioManager.playSfx("cong-chieng");
        audioManager.crossfadeTo2027();

        if (manifestText.trim().length > 0) {
          setShowLaunchedManifest(true);
          if (manifestFloatTimerRef.current !== null) {
            window.clearTimeout(manifestFloatTimerRef.current);
          }
          manifestFloatTimerRef.current = window.setTimeout(() => {
            setShowLaunchedManifest(false);
          }, 4200);
        }

        const reduced = window.matchMedia(
          "(prefers-reduced-motion: reduce)"
        ).matches;
        if (!reduced) {
          confetti({
            particleCount: 70,
            spread: 80,
            origin: { x: 0.5, y: 0.36 },
            colors: FINALE_CONFETTI_COLORS,
            disableForReducedMotion: true,
          });
          finaleConfettiTimersRef.current.push(
            window.setTimeout(() => {
              confetti({
                particleCount: 45,
                angle: 60,
                spread: 60,
                origin: { x: 0.14, y: 0.62 },
                colors: FINALE_CONFETTI_COLORS,
                disableForReducedMotion: true,
              });
            }, 380),
            window.setTimeout(() => {
              confetti({
                particleCount: 45,
                angle: 120,
                spread: 60,
                origin: { x: 0.86, y: 0.62 },
                colors: FINALE_CONFETTI_COLORS,
                disableForReducedMotion: true,
              });
            }, 760)
          );
        }
      }, 260);

      flashEndTimerRef.current = window.setTimeout(() => {
        setIsGoldenFlashing(false);
      }, 780);
    },
    [manifestText]
  );

  // 5. Real-time NYE Clock (hydration-safe: only runs inside useEffect)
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

  // 6. Scroll -> 3D progressRef + Lenis Smooth Driving (strictly cleaned up)
  useEffect(() => {
    if (!hasEntered || era !== "2026") {
      lenisRef.current = null;
      return;
    }

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    let hudRafId: number | null = null;

    const commitProgress = (rawProgress: number, rawVelocity: number) => {
      const clamped = Math.max(0, Math.min(1, rawProgress));
      // Map scroll 0..1 to road spline 0.02..0.98
      const mappedT = 0.02 + clamped * 0.96;
      progressRef.current = mappedT;
      velocityRef.current = rawVelocity;

      if (velocityDecayTimerRef.current !== null) {
        window.clearTimeout(velocityDecayTimerRef.current);
      }
      velocityDecayTimerRef.current = window.setTimeout(() => {
        velocityRef.current = 0;
      }, 140);

      if (hudRafId === null) {
        hudRafId = window.requestAnimationFrame(() => {
          hudRafId = null;
          setDisplayProgress((prev) =>
            Math.abs(prev - clamped) > 0.003 || clamped === 0 || clamped === 1
              ? clamped
              : prev
          );
          const nextSeason = getSeasonAtProgress(mappedT);
          setActiveSeason((prev) => (prev === nextSeason ? prev : nextSeason));
          if (clamped < 0.84) {
            setPlazaCardDismissed(false);
          }
        });
      }
    };

    if (!isPreview && !reducedMotion) {
      const prevScrollBehavior = document.documentElement.style.scrollBehavior;
      document.documentElement.style.scrollBehavior = "auto";

      const lenis = new Lenis({
        lerp: 0.085,
        smoothWheel: true,
        wheelMultiplier: 0.92,
      });
      lenisRef.current = lenis;

      const handleLenisScroll = (instance: Lenis) => {
        const limit = instance.limit > 0 ? instance.limit : 1;
        commitProgress(instance.scroll / limit, instance.velocity);
      };

      lenis.on("scroll", handleLenisScroll);

      let rafLoopId = 0;
      const raf = (time: number) => {
        lenis.raf(time);
        rafLoopId = window.requestAnimationFrame(raf);
      };
      rafLoopId = window.requestAnimationFrame(raf);

      // Sync initial scroll position
      const initLimit =
        Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      commitProgress(window.scrollY / initLimit, 0);

      return () => {
        window.cancelAnimationFrame(rafLoopId);
        if (hudRafId !== null) window.cancelAnimationFrame(hudRafId);
        lenis.off("scroll", handleLenisScroll);
        lenis.destroy();
        lenisRef.current = null;
        document.documentElement.style.scrollBehavior = prevScrollBehavior;
      };
    }

    // Native scroll fallback for /create preview modal or prefers-reduced-motion
    const scrollTarget = isPreview ? findScrollParent(rootRef.current) : null;
    let lastTop = scrollTarget ? scrollTarget.scrollTop : window.scrollY;
    let lastTs = performance.now();

    const handleNativeScroll = () => {
      const now = performance.now();
      const dt = Math.max(16, now - lastTs);
      const top = scrollTarget ? scrollTarget.scrollTop : window.scrollY;
      const maxScroll = scrollTarget
        ? Math.max(1, scrollTarget.scrollHeight - scrollTarget.clientHeight)
        : Math.max(
            1,
            document.documentElement.scrollHeight - window.innerHeight
          );
      const vel = ((top - lastTop) / dt) * 16;
      lastTop = top;
      lastTs = now;
      commitProgress(top / maxScroll, vel);
    };

    const listenerNode: Window | HTMLElement = scrollTarget ?? window;
    listenerNode.addEventListener("scroll", handleNativeScroll, {
      passive: true,
    });
    handleNativeScroll();

    return () => {
      if (hudRafId !== null) window.cancelAnimationFrame(hudRafId);
      listenerNode.removeEventListener("scroll", handleNativeScroll);
    };
  }, [hasEntered, era, isPreview]);

  // 7. Compute Final Climax Second (1..5s test OR 1..10s real) + play phach-flip on tick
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

  // Close album drawer on Escape
  useEffect(() => {
    if (!isAlbumOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsAlbumOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isAlbumOpen]);

  // Handlers
  const handleEnterJourney = useCallback(() => {
    audioManager.unlockAndStart();
    setHasEntered(true);

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!reduced) {
      confetti({
        particleCount: 55,
        spread: 75,
        origin: { x: 0.5, y: 0.7 },
        colors: ["#E63946", "#FFB703", "#FF6B2B", "#1B998B", "#FF8FA3"],
        disableForReducedMotion: true,
      });
    }
  }, []);

  const handleToggleMute = useCallback(() => {
    const nextMuted = audioManager.toggleMute();
    setIsMuted(nextMuted);
  }, []);

  const handleHonk = useCallback(() => {
    setHonkCount((prev) => prev + 1);
    audioManager.playSfx("engine-start");
    confetti({
      particleCount: 18,
      spread: 50,
      startVelocity: 22,
      origin: { x: 0.5, y: 0.88 },
      colors: ["#E63946", "#FFB703", "#FF6B2B", "#1B998B"],
      disableForReducedMotion: true,
    });
  }, []);

  const handleJumpToProgress = useCallback(
    (targetProgress: number) => {
      const clamped = Math.max(0, Math.min(1, targetProgress));
      setPlazaCardDismissed(false);

      const scrollParent = isPreview ? findScrollParent(rootRef.current) : null;
      const maxScroll = scrollParent
        ? Math.max(1, scrollParent.scrollHeight - scrollParent.clientHeight)
        : Math.max(
            1,
            document.documentElement.scrollHeight - window.innerHeight
          );
      const targetY = clamped * maxScroll;

      if (lenisRef.current) {
        lenisRef.current.scrollTo(targetY, { duration: 1.35 });
      } else if (scrollParent) {
        scrollParent.scrollTo({ top: targetY, behavior: "smooth" });
      } else {
        window.scrollTo({ top: targetY, behavior: "smooth" });
      }
    },
    [isPreview]
  );

  const handleCollectItem = useCallback(
    (id: CollectibleId) => {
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

      const item = getCollectibleById(id) ?? null;
      if (item) {
        setRecentToast(item);
        if (toastTimerRef.current !== null) {
          window.clearTimeout(toastTimerRef.current);
        }
        toastTimerRef.current = window.setTimeout(() => {
          setRecentToast(null);
        }, 4000);
      }

      audioManager.playSfx("collect-ting");
      confetti({
        particleCount: 24,
        spread: 55,
        origin: { x: 0.85, y: 0.16 },
        colors: ["#E63946", "#FFB703", "#1B998B", "#FF6B2B"],
        disableForReducedMotion: true,
      });
    },
    [slug]
  );

  const handleDismissToast = useCallback(() => {
    setRecentToast(null);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
  }, []);

  const handleStartTestCountdown = useCallback(() => {
    if (testIntervalRef.current !== null) {
      window.clearInterval(testIntervalRef.current);
      testIntervalRef.current = null;
    }

    setHonkCount((prev) => prev + 1);
    audioManager.playSfx("engine-start");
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

  const handleOpenPostNyeGate = useCallback(() => {
    triggerGoldenFlashTo2027(false);
  }, [triggerGoldenFlashTo2027]);

  const handleExitTestMode = useCallback(() => {
    audioManager.revertTo2026();
    setIsLuckyDrawOpen(false);
    setIsTestMode(false);
    setShowLaunchedManifest(false);
    setEra("2026");
    setPlazaCardDismissed(false);

    if (exitTestScrollTimerRef.current !== null) {
      window.clearTimeout(exitTestScrollTimerRef.current);
    }
    exitTestScrollTimerRef.current = window.setTimeout(() => {
      handleJumpToProgress(0.98);
    }, 120);
  }, [handleJumpToProgress]);

  const handleSkyClick = useCallback((ndcX: number, ndcY: number) => {
    burstIdRef.current += 1;
    setBurstRequest({ id: burstIdRef.current, x: ndcX, y: ndcY });
    audioManager.playSfx("firework-pop");
  }, []);

  const handleSelectFrame = useCallback(
    (frameId: CardFrame) => {
      const allRoadCollected = ROAD_COLLECTIBLES.every((c) =>
        collectedIds.includes(c.id)
      );
      const unlocked = allRoadCollected || frameId === data.cardFrame;
      if (!unlocked) {
        setLockedHintPulse(true);
        if (lockedPulseTimerRef.current !== null) {
          window.clearTimeout(lockedPulseTimerRef.current);
        }
        lockedPulseTimerRef.current = window.setTimeout(() => {
          setLockedHintPulse(false);
        }, 900);
        return;
      }

      if (frameId !== activeFrame) {
        setActiveFrame(frameId);
        audioManager.playSfx("phach-flip");
      }
    },
    [activeFrame, collectedIds, data.cardFrame]
  );

  const showShareFeedback = useCallback((message: string) => {
    setShareToast(message);
    if (shareTimerRef.current !== null) {
      window.clearTimeout(shareTimerRef.current);
    }
    shareTimerRef.current = window.setTimeout(() => {
      setShareToast(null);
    }, 3200);
  }, []);

  const handleShareCard = useCallback(async () => {
    const shareUrl =
      typeof window !== "undefined"
        ? slug === "home"
          ? window.location.origin
          : `${window.location.origin}/r/${slug}`
        : "/";
    const shareTitle = `Chúc Mừng Năm Mới Đinh Mùi 2027 — Thiệp từ ${data.ownerName}`;
    const shareText = `Lên chuyến xe 3D đón Giao thừa Đinh Mùi 2027 và mở thiệp chúc Tết từ ${data.ownerName} nhé!`;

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
        showShareFeedback("Đã mở hộp thoại chia sẻ thiệp Tết!");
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
        showShareFeedback("Đã sao chép link thiệp chúc Tết!");
        return;
      } catch {
        // Fallback below
      }
    }

    showShareFeedback(`Link thiệp: ${shareUrl}`);
  }, [data.ownerName, showShareFeedback, slug]);

  // 3D Tilt handlers for Màn 6 Greeting Card
  const handleCardPointerMove = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      if (prefersReducedMotion || e.pointerType === "touch") return;
      const rect = e.currentTarget.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const px = (e.clientX - rect.left) / rect.width;
      const py = (e.clientY - rect.top) / rect.height;
      setCardTilt({
        rx: -(py - 0.5) * 12,
        ry: (px - 0.5) * 14,
        gx: Math.round(px * 100),
        gy: Math.round(py * 100),
      });
    },
    [prefersReducedMotion]
  );

  const handleCardPointerLeave = useCallback(() => {
    setCardTilt({ rx: 0, ry: 0, gx: 50, gy: 50 });
  }, []);

  // Derived values
  const odoKm = Math.round(displayProgress * 2026);
  const isAtPlaza = hasEntered && era === "2026" && displayProgress >= 0.87;
  const isAfterNYE = timeRemaining?.isAfterNYE ?? false;
  const activeChapterObj = useMemo(
    () => data.chapters.find((c) => c.id === activeSeason),
    [activeSeason, data.chapters]
  );
  const activeStoryAct = STORY_ACTS[activeSeason];
  const activeArchetypeInfo = getArchetypeOption(archetype);
  const activeSeasonConfig = getSeasonConfig(activeSeason);
  const collectedRoadCount = ROAD_COLLECTIBLES.filter((c) =>
    collectedIds.includes(c.id)
  ).length;
  const allFramesUnlocked = collectedRoadCount === ROAD_COLLECTIBLES.length;
  const hasHiddenEgg = collectedIds.includes("quat-giay-to-he");
  const isDarkFrame = activeFrame === "son-mai";
  const isCeramicFrame = activeFrame === "gom-men-lam";
  const wishIsSealed = data.lockWishUntilNYE && isTestMode;
  const trimmedManifest = manifestText.trim();

  // Filtered album moments
  const filteredAlbumMoments = useMemo(() => {
    if (albumSeasonFilter === "all") return allMoments;
    const found = data.chapters.find((c) => c.id === albumSeasonFilter);
    return found?.moments ?? [];
  }, [albumSeasonFilter, allMoments, data.chapters]);

  const visibleAlbumMoments = useMemo(
    () => filteredAlbumMoments.slice(0, albumVisibleCount),
    [albumVisibleCount, filteredAlbumMoments]
  );

  return (
    <div
      ref={rootRef}
      className="relative min-h-screen w-full text-[var(--text-primary)]"
    >
      {/* ================= LIVE 3D WEBGL TET WORLD ================= */}
      <TetWorldCanvas
        data={data}
        stats={stats}
        entered={hasEntered}
        era={era}
        progressRef={progressRef}
        velocityRef={velocityRef}
        vehicle={activeVehicle}
        outfit={activeOutfit}
        honkCount={honkCount}
        collectedIds={collectedIds}
        burstRequest={burstRequest}
        onCollectItem={handleCollectItem}
        onSelectMoment={setInspectedMoment}
        onSkyClick={handleSkyClick}
      />

      {/* ================= VIRTUAL SCROLL TRACK (pointer-events-none so 3D raycasts work!) ================= */}
      {hasEntered && era === "2026" && (
        <div
          aria-hidden="true"
          className="pointer-events-none relative z-10 min-h-[620vh] w-full"
        />
      )}

      {/* ================= INTRO OVERLAY (Transparent over LIVE orbiting 3D Diorama) ================= */}
      <AnimatePresence>
        {!hasEntered && (
          <motion.section
            key="intro-3d-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, y: -24, scale: 0.98 }
            }
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            aria-label="Cổng khởi hành Bon Bon Chở Tết 3D"
            className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-between p-4 sm:p-8"
          >
            {/* Subtle top & bottom atmospheric gradient vignettes for typography contrast */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-52 bg-gradient-to-b from-[#FFFBF0]/80 via-[#FFFBF0]/35 to-transparent"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-64 bg-gradient-to-t from-[#FFFBF0]/88 via-[#FFFBF0]/45 to-transparent"
            />

            {/* Top Editorial Title — keeps center completely open for the live 3D vehicle! */}
            <div className="pointer-events-auto relative z-10 mx-auto mt-2 flex w-full max-w-2xl flex-col items-center text-center">
              {isPreview && (
                <button
                  type="button"
                  onClick={() => setHasEntered(true)}
                  className="mb-3 inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#231F20]/15 bg-white/85 px-3.5 py-1 text-xs font-bold text-[#231F20] shadow-sm backdrop-blur-md hover:bg-white"
                >
                  <FastForward className="h-3.5 w-3.5 text-[#E63946]" aria-hidden="true" />
                  <span>Bỏ qua cổng chào</span>
                </button>
              )}

              <h1 className="font-display text-4xl sm:text-6xl font-extrabold tracking-tight text-[#231F20] drop-shadow-[0_2px_18px_rgba(255,251,240,0.95)]">
                Bon Bon Chở Tết
              </h1>
              <p className="mt-1 font-display text-lg sm:text-2xl font-bold text-[#C1121F]">
                Hành trình Bính Ngọ 2026 cùng {data.ownerName}
              </p>
              <p className="mt-2.5 max-w-lg rounded-2xl border border-[#231F20]/8 bg-[#FFFBF0]/72 px-4 py-2.5 text-xs sm:text-sm font-medium leading-relaxed text-[#463F3A] backdrop-blur-md">
                {data.introMessage}
              </p>
            </div>

            {/* Bottom Controls: Live 3D Vehicle/Outfit Switcher + Luminous Primary CTA */}
            <div className="pointer-events-auto relative z-10 mx-auto mb-2 flex w-full max-w-xl flex-col items-center gap-3.5">
              {/* Live 3D Customization Switcher */}
              <div className="flex flex-wrap items-center justify-center gap-2 rounded-full border border-[#231F20]/10 bg-[#FFFBF0]/78 p-1.5 shadow-[0_10px_32px_rgba(35,20,10,0.1)] backdrop-blur-xl">
                {VEHICLE_OPTIONS.map((v) => {
                  const selected = activeVehicle === v.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setActiveVehicle(v.id)}
                      aria-pressed={selected}
                      className={cn(
                        "cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-bold transition-all",
                        selected
                          ? "bg-[#231F20] text-[#FFFBF0] shadow-sm"
                          : "text-[#5C534E] hover:bg-white/70 hover:text-[#231F20]"
                      )}
                    >
                      {v.label}
                    </button>
                  );
                })}
                <span
                  aria-hidden="true"
                  className="hidden sm:inline-block h-4 w-px bg-[#231F20]/15 mx-0.5"
                />
                {OUTFIT_OPTIONS.map((o) => {
                  const selected = activeOutfit === o.id;
                  return (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() => setActiveOutfit(o.id)}
                      aria-pressed={selected}
                      className={cn(
                        "cursor-pointer rounded-full px-3 py-1.5 text-xs font-bold transition-all",
                        selected
                          ? "bg-[#E63946] text-[#FFFBF0] shadow-sm"
                          : "text-[#5C534E] hover:bg-white/70 hover:text-[#231F20]"
                      )}
                    >
                      {o.label}
                    </button>
                  );
                })}
              </div>

              {/* Mythic Journey Archetype Selector (Con Rồng Cháu Tiên) */}
              <div className="flex flex-col items-center gap-1.5">
                <span className="text-[11px] font-bold text-[#463F3A]">
                  Chọn khí chất hành trình của bạn
                </span>
                <div
                  role="group"
                  aria-label="Chọn khí chất hành trình của bạn"
                  className="flex flex-wrap items-center justify-center gap-2"
                >
                  {ARCHETYPE_OPTIONS.map((option) => {
                    const selected = archetype === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => setArchetype(option.id)}
                        aria-pressed={selected}
                        className={cn(
                          "inline-flex cursor-pointer items-center gap-2 rounded-full border px-4 py-1.5 text-xs font-bold backdrop-blur-xl transition-all",
                          selected
                            ? "border-[#E63946] bg-[#231F20] text-[#FFD166] shadow-[0_8px_24px_rgba(35,31,32,0.28)]"
                            : "border-[#231F20]/12 bg-[#FFFBF0]/82 text-[#231F20] hover:bg-white"
                        )}
                      >
                        <span>{option.label}</span>
                        <span
                          className={cn(
                            "hidden sm:inline text-[11px] font-medium",
                            selected ? "text-[#FFFBF0]/80" : "text-[#5C534E]"
                          )}
                        >
                          — {option.tagline}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Primary Bouncy Launch CTA */}
              <motion.button
                type="button"
                onClick={handleEnterJourney}
                whileHover={
                  prefersReducedMotion ? undefined : { scale: 1.03, y: -2 }
                }
                whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
                transition={{ type: "spring", stiffness: 320, damping: 22 }}
                className="inline-flex cursor-pointer items-center gap-2.5 rounded-full bg-gradient-to-r from-[#E63946] via-[#F24C3D] to-[#FF6B2B] px-8 py-4 font-display text-lg sm:text-xl font-extrabold text-[#FFFBF0] shadow-[0_14px_38px_rgba(230,57,70,0.42)] ring-2 ring-[#FFFBF0]/70 hover:brightness-105 transition-all"
              >
                <span>Vặn ga mở năm 2026</span>
                <ArrowRight className="h-5 w-5" aria-hidden="true" />
              </motion.button>

              <p className="text-[11px] sm:text-xs font-medium text-[#5C534E]">
                Chạm nút trên để xoay góc lái 3D và mở nhạc xuân nhẹ nhàng
              </p>
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      {/* ================= TOP FLOATING GLASS BAR ================= */}
      {hasEntered && (
        <header
          className={cn(
            "pointer-events-none fixed inset-x-3 sm:inset-x-4 z-50 flex items-center justify-between gap-2",
            isPreview ? "top-16" : "top-3 sm:top-4"
          )}
        >
          {/* Left Cluster: Active Chapter Pill + Create Link */}
          <div className="pointer-events-auto flex items-center gap-2 min-w-0 max-w-[54vw] sm:max-w-[52vw]">
            <div
              className={cn(
                "flex items-center gap-2 rounded-full border px-3.5 py-2 text-xs backdrop-blur-xl transition-colors min-w-0",
                era === "2027"
                  ? "border-[#FFD166]/25 bg-[#120E36]/68 text-[#FFFBF0] shadow-[0_10px_28px_rgba(5,3,20,0.4)]"
                  : "border-[#231F20]/10 bg-[#FFFBF0]/78 text-[#231F20] shadow-[0_10px_28px_rgba(35,20,10,0.1)]"
              )}
            >
              <Compass
                className={cn(
                  "h-3.5 w-3.5 shrink-0",
                  era === "2027" ? "text-[#FFD166]" : "text-[#E63946]"
                )}
                aria-hidden="true"
              />
              <span className="truncate font-bold">
                {era === "2027"
                  ? "Xuân Đinh Mùi 2027"
                  : isAtPlaza
                    ? "Sân Vận Động Trống Đồng"
                    : activeStoryAct.fullTitle ||
                      activeChapterObj?.title ||
                      activeSeasonConfig.title}
              </span>
              {era === "2026" && !isAtPlaza && (
                <span className="hidden lg:inline shrink-0 text-[11px] font-medium text-[#5C534E]">
                  — Cuộn để lái xe • Bấm ảnh 3D để xem
                </span>
              )}
            </div>

            <Link
              href="/create"
              className={cn(
                "hidden sm:inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-bold backdrop-blur-xl transition-all",
                era === "2027"
                  ? "border-[#FFD166]/35 bg-[#FF4D5A]/85 text-[#FFFBF0] hover:bg-[#FF4D5A]"
                  : "border-[#E63946]/25 bg-[#E63946] text-[#FFFBF0] shadow-[0_6px_18px_rgba(230,57,70,0.28)] hover:bg-[#d32f3d]"
              )}
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Tạo chuyến xe</span>
            </Link>

            {isPreview && era === "2026" && (
              <button
                type="button"
                onClick={() => setHasEntered(false)}
                className="hidden md:inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border border-[#231F20]/12 bg-[#FFFBF0]/82 px-3 py-2 text-xs font-semibold text-[#231F20] backdrop-blur-xl hover:bg-white"
              >
                <Eye className="h-3.5 w-3.5 text-[#E63946]" aria-hidden="true" />
                <span>Cổng chào</span>
              </button>
            )}
          </div>

          {/* Right Cluster: Fireworks CTA + Album + Inline CulturalTrunk + Audio Mute */}
          <div className="pointer-events-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
            {era === "2026" && (
              <motion.button
                type="button"
                onClick={
                  isAfterNYE
                    ? handleOpenPostNyeGate
                    : handleStartTestCountdown
                }
                disabled={isTestCountdown}
                whileHover={prefersReducedMotion ? undefined : { scale: 1.04 }}
                whileTap={prefersReducedMotion ? undefined : { scale: 0.95 }}
                aria-label="Đếm ngược 5 giây và xem pháo hoa Giao thừa 2027"
                className={cn(
                  "inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#FFD166]/90 bg-gradient-to-r from-[#E63946] via-[#FF6B2B] to-[#FFB703] px-3 py-2 text-xs font-extrabold text-[#FFFBF0] shadow-[0_6px_22px_rgba(255,107,43,0.45)] backdrop-blur-xl transition-all hover:brightness-110",
                  isTestCountdown && "opacity-60 cursor-not-allowed"
                )}
              >
                <span aria-hidden="true">🎆</span>
                <span>Pháo hoa</span>
              </motion.button>
            )}

            <button
              type="button"
              onClick={() => {
                setAlbumVisibleCount(ALBUM_PAGE_SIZE);
                setIsAlbumOpen(true);
              }}
              aria-label={`Mở Album tất cả ${stats.totalMoments} ảnh`}
              className={cn(
                "inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-2 text-xs font-bold backdrop-blur-xl transition-all",
                era === "2027"
                  ? "border-[#FFD166]/25 bg-[#120E36]/68 text-[#FFFBF0] hover:bg-[#22195E]/80"
                  : "border-[#231F20]/10 bg-[#FFFBF0]/80 text-[#231F20] shadow-[0_8px_24px_rgba(35,20,10,0.1)] hover:bg-white"
              )}
            >
              <Images
                className={cn(
                  "h-3.5 w-3.5 shrink-0",
                  era === "2027" ? "text-[#FFD166]" : "text-[#1D4E89]"
                )}
                aria-hidden="true"
              />
              <span className="hidden sm:inline">Album</span>
              <span className="font-mono tabular-nums">({stats.totalMoments})</span>
            </button>

            <CulturalTrunk
              inline
              collectedIds={collectedIds}
              recentToast={recentToast}
              onDismissToast={handleDismissToast}
            />

            <button
              type="button"
              onClick={handleToggleMute}
              aria-label={isMuted ? "Bật âm thanh" : "Tắt âm thanh"}
              aria-pressed={isMuted}
              className={cn(
                "inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border backdrop-blur-xl transition-all",
                era === "2027"
                  ? "border-[#FFD166]/30 bg-[#120E36]/68 text-[#FFD166] hover:bg-[#22195E]/80"
                  : isMuted
                    ? "border-[#231F20]/10 bg-[#FFFBF0]/80 text-[#5C534E] shadow-[0_8px_24px_rgba(35,20,10,0.1)]"
                    : "border-[#1B998B]/30 bg-[#1B998B] text-[#FFFBF0] shadow-[0_8px_20px_rgba(27,153,139,0.28)]"
              )}
            >
              {isMuted ? (
                <VolumeX className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Volume2 className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </header>
      )}

      {/* ================= CINEMATIC 4-ACT STORYTELLING OVERLAY ================= */}
      <StoryBeatOverlay
        activeSeason={activeSeason}
        progress={displayProgress}
        archetype={archetype}
        entered={hasEntered}
        era={era}
      />

      {/* ================= BOTTOM FLOATING GLASS JOURNEY DOCK (Era 2026) ================= */}
      {hasEntered && era === "2026" && (
        <div
          role="region"
          aria-label="Thanh điều hướng hành trình 3D"
          className="pointer-events-auto fixed bottom-3.5 left-1/2 z-40 w-[calc(100%-1.25rem)] max-w-2xl -translate-x-1/2"
        >
          <div className="flex items-center gap-2 sm:gap-3 rounded-full border border-[#231F20]/10 bg-[#FFFBF0]/80 px-3 py-2 sm:px-4 text-[#231F20] shadow-[0_14px_44px_rgba(35,20,10,0.14)] backdrop-blur-xl">
            {/* Left: ODO 0000 -> 2026 km */}
            <div className="flex shrink-0 flex-col leading-none pl-1">
              <span className="text-[10px] font-semibold text-[#5C534E]">
                Quãng đường
              </span>
              <div className="mt-0.5 flex items-baseline gap-0.5 font-mono text-sm sm:text-base font-bold tabular-nums text-[#E63946]">
                <NumberFlow
                  value={odoKm}
                  format={{ minimumIntegerDigits: 4, useGrouping: false }}
                />
                <span className="font-sans text-[10px] font-semibold text-[#5C534E]">
                  km
                </span>
              </div>
            </div>

            {/* Center: Interactive 5-Waypoint Jump Bar + Live Progress Track */}
            <div className="flex flex-1 flex-col gap-1 min-w-0">
              <div className="flex items-center justify-between gap-1">
                {JOURNEY_WAYPOINTS.map((wp) => {
                  const mappedDisplayT = 0.02 + displayProgress * 0.96;
                  const isActive =
                    mappedDisplayT >= wp.rangeStart &&
                    mappedDisplayT < wp.rangeEnd;
                  return (
                    <button
                      key={wp.id}
                      type="button"
                      onClick={() => handleJumpToProgress(wp.t)}
                      className={cn(
                        "flex-1 cursor-pointer truncate rounded-full px-1.5 py-1 text-[11px] sm:text-xs font-bold transition-all text-center",
                        isActive
                          ? "bg-[#E63946] text-[#FFFBF0] shadow-[0_4px_12px_rgba(230,57,70,0.3)]"
                          : "text-[#5C534E] hover:bg-[#231F20]/6 hover:text-[#231F20]"
                      )}
                    >
                      <span className="sm:hidden">{wp.shortLabel}</span>
                      <span className="hidden sm:inline">{wp.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="relative h-1 w-full overflow-hidden rounded-full bg-[#231F20]/10">
                <div
                  className="h-full w-full origin-left rounded-full bg-gradient-to-r from-[#E63946] via-[#FF6B2B] to-[#FFB703]"
                  style={{
                    transform: `scaleX(${Math.max(0.02, displayProgress)})`,
                    willChange: "transform",
                  }}
                />
              </div>
            </div>

            {/* Right: Horn "Bíp!" Button */}
            <motion.button
              type="button"
              onClick={handleHonk}
              whileHover={prefersReducedMotion ? undefined : { scale: 1.05 }}
              whileTap={prefersReducedMotion ? undefined : { scale: 0.92 }}
              transition={{ type: "spring", stiffness: 360, damping: 20 }}
              aria-label="Bấm còi xe"
              className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full bg-[#FFB703] px-3 py-2 text-xs font-extrabold text-[#231F20] shadow-[0_6px_16px_rgba(255,183,3,0.35)] hover:brightness-105 transition-all"
            >
              <Megaphone className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Bíp!</span>
            </motion.button>
          </div>
        </div>
      )}

      {/* ================= MÀN 5: GLASS COUNTDOWN SANCTUARY (At Trống Đồng Plaza, progress >= 0.87) ================= */}
      <AnimatePresence>
        {isAtPlaza && !plazaCardDismissed && (
          <motion.section
            key="man-5-countdown-sanctuary"
            initial={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, y: 28, scale: 0.96 }
            }
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, y: 20, scale: 0.97 }
            }
            transition={{ type: "spring", stiffness: 260, damping: 26 }}
            aria-label="Trạm đếm ngược Giao thừa Đinh Mùi 2027"
            className="pointer-events-none fixed inset-x-0 top-16 bottom-24 z-30 flex items-center justify-center px-4"
          >
            <div className="pointer-events-auto relative max-h-full w-full max-w-2xl overflow-y-auto rounded-[32px] border border-white/60 bg-[#FFFBF0]/82 p-5 sm:p-7 text-center text-[#231F20] shadow-[0_24px_72px_rgba(20,12,8,0.2)] backdrop-blur-2xl space-y-5">
              {/* Subtle toggle to peek at the 3D Trống Đồng plaza unobstructed */}
              <button
                type="button"
                onClick={() => setPlazaCardDismissed(true)}
                aria-label="Ẩn bảng để ngắm Quảng trường Trống Đồng 3D"
                title="Ngắm Quảng trường 3D"
                className="absolute right-4 top-4 inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-[#231F20]/10 bg-white/75 text-[#5C534E] hover:bg-white hover:text-[#231F20] transition-colors"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>

              {/* Header + Stats */}
              <div className="space-y-2 px-4">
                <h2 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-[#231F20]">
                  {isAfterNYE
                    ? "Đã bước sang Đinh Mùi 2027!"
                    : "Sắp chạm mốc Giao thừa 2027"}
                </h2>
                <p className="text-sm sm:text-base font-medium text-[#5C534E]">
                  Đã bon bon qua{" "}
                  <strong className="font-display text-[#E63946] tabular-nums">
                    {stats.totalMoments}
                  </strong>{" "}
                  khoảnh khắc trong năm Bính Ngọ
                </p>
                {stats.busiestMonthLabel && (
                  <div className="inline-flex items-center gap-1.5 rounded-full border border-[#231F20]/10 bg-white/80 px-3.5 py-1 text-xs font-semibold text-[#231F20]">
                    <Calendar
                      className="h-3.5 w-3.5 text-[#FF6B2B]"
                      aria-hidden="true"
                    />
                    <span>
                      Tháng sôi nổi nhất:{" "}
                      <strong className="text-[#E63946]">
                        {stats.busiestMonthLabel}
                      </strong>{" "}
                      ({stats.busiestMonthCount} ảnh)
                    </span>
                  </div>
                )}
              </div>

              {/* Live 4-Block Countdown OR Post-NYE Celebration Gate */}
              {isAfterNYE ? (
                <div className="rounded-[24px] border border-[#FFB703]/45 bg-gradient-to-br from-[#FFF6E5] to-[#FFE8BF] p-5 space-y-4">
                  <p className="text-sm sm:text-base text-[#463F3A]">
                    Bầu trời pháo hoa 3D, đèn trời và thiệp chúc Tết từ{" "}
                    <strong className="text-[#231F20]">{data.ownerName}</strong>{" "}
                    đã sẵn sàng đón bạn!
                  </p>
                  <motion.button
                    type="button"
                    onClick={handleOpenPostNyeGate}
                    whileHover={
                      prefersReducedMotion ? undefined : { scale: 1.03, y: -2 }
                    }
                    whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
                    className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#E63946] to-[#FF6B2B] px-7 py-3.5 font-display text-lg font-extrabold text-[#FFFBF0] shadow-[0_12px_32px_rgba(230,57,70,0.38)]"
                  >
                    <Sparkles className="h-5 w-5 text-[#FFD166]" aria-hidden="true" />
                    <span>Mở cổng đón pháo hoa</span>
                  </motion.button>
                </div>
              ) : (
                <div className="space-y-2">
                  <div
                    className="grid grid-cols-4 gap-2 sm:gap-3"
                    aria-label="Đồng hồ đếm ngược tới Giao thừa Đinh Mùi 2027"
                  >
                    {TIME_UNITS.map((unit) => {
                      const val = timeRemaining ? timeRemaining[unit.key] : null;
                      return (
                        <div
                          key={unit.key}
                          className="flex flex-col items-center justify-center rounded-2xl border border-[#231F20]/10 bg-white/88 px-2 py-3 sm:py-4 shadow-[0_8px_22px_rgba(35,20,10,0.06)]"
                        >
                          <div className="font-mono text-2xl sm:text-4xl font-bold tracking-tight text-[#E63946] tabular-nums leading-none">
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
                          <span className="mt-1.5 text-[11px] font-semibold text-[#5C534E]">
                            {unit.label}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                  <p className="font-mono text-[11px] text-[#5C534E] tabular-nums">
                    00:00:00 Thứ Bảy 06/02/2027 • Mùng 1 Tết Đinh Mùi (UTC+7)
                  </p>
                </div>
              )}

              {/* Manifest Station */}
              <ManifestStation
                enableTrend2026={data.enableTrend2026}
                value={manifestText}
                onChange={setManifestText}
              />

              {/* Sealed Wish Preview if lockWishUntilNYE */}
              {!isAfterNYE && data.lockWishUntilNYE && (
                <div className="flex items-start gap-3.5 rounded-2xl border border-[#E63946]/25 bg-[#FFF5F6]/85 p-4 text-left">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E63946] text-[#FFFBF0]">
                    <Lock className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div className="space-y-0.5">
                    <p className="font-display text-sm sm:text-base font-extrabold text-[#231F20]">
                      Phong bì lời chúc đang được niêm phong
                    </p>
                    <p className="text-xs text-[#5C534E] leading-relaxed">
                      Lời chúc của <strong>{data.ownerName}</strong> sẽ tự động
                      mở khóa đúng 00:00 Giao thừa 06/02/2027.
                    </p>
                  </div>
                </div>
              )}

              {/* 3 Crisp Action Buttons */}
              {!isAfterNYE ? (
                <div className="grid grid-cols-1 sm:grid-cols-3 items-start gap-2.5">
                  <Link
                    href="/create"
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#E63946] px-4 py-3 text-xs sm:text-sm font-bold text-[#FFFBF0] shadow-[0_8px_22px_rgba(230,57,70,0.3)] hover:bg-[#d32f3d] transition-colors text-center"
                  >
                    <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Tạo chuyến xe Tết của riêng bạn</span>
                  </Link>

                  <PushSubscribeButton
                    recapSlug={slug}
                    className="w-full justify-center"
                  />

                  <button
                    type="button"
                    onClick={handleStartTestCountdown}
                    disabled={isTestCountdown}
                    className={cn(
                      "inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#FF6B2B] to-[#FFB703] px-4 py-3 text-xs sm:text-sm font-bold text-[#231F20] shadow-[0_8px_22px_rgba(255,107,43,0.28)] hover:brightness-105 transition-all",
                      isTestCountdown && "opacity-60 cursor-not-allowed"
                    )}
                  >
                    <Megaphone className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Bấm còi chạy thử 5s Giao thừa</span>
                  </button>
                </div>
              ) : (
                <div className="flex justify-center">
                  <Link
                    href="/create"
                    className="inline-flex items-center gap-2 rounded-full border border-[#231F20]/15 bg-white/85 px-5 py-2.5 text-sm font-bold text-[#231F20] hover:bg-white transition-colors"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>Tạo chuyến xe Tết của riêng bạn</span>
                  </Link>
                </div>
              )}
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      {/* Restore Countdown Sanctuary Button if user hid it to admire 3D Trống Đồng Plaza */}
      {isAtPlaza && plazaCardDismissed && (
        <button
          type="button"
          onClick={() => setPlazaCardDismissed(false)}
          className="pointer-events-auto fixed bottom-24 left-1/2 z-30 -translate-x-1/2 inline-flex cursor-pointer items-center gap-2 rounded-full border border-white/50 bg-[#FFFBF0]/88 px-5 py-2.5 text-xs sm:text-sm font-bold text-[#E63946] shadow-[0_12px_32px_rgba(20,12,8,0.16)] backdrop-blur-xl hover:bg-white"
        >
          <Sparkles className="h-4 w-4" aria-hidden="true" />
          <span>Mở bảng Đếm ngược Giao thừa</span>
        </button>
      )}

      {/* ================= ERA 2027 FULLSCREEN FIREWORKS-JS LAYER (above z-0 3D sky, below z-30 card) ================= */}
      {hasEntered && era === "2027" && (
        <div
          ref={fireworksHostRef}
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-20"
        />
      )}

      {/* ================= MÀN 6: INTERACTIVE 3D-TILT GREETING CARD FINALE (Era 2027) ================= */}
      {hasEntered && era === "2027" && (
        <div className="pointer-events-none fixed inset-0 z-30 flex flex-col items-center justify-between overflow-y-auto px-4 pt-16 pb-6 sm:pt-20">
          {/* Launched Manifest Floating Sky Lantern */}
          <AnimatePresence>
            {showLaunchedManifest && trimmedManifest.length > 0 && (
              <motion.div
                key="sky-lantern-manifest"
                initial={
                  prefersReducedMotion
                    ? { opacity: 0 }
                    : { opacity: 0, y: 120, scale: 0.85 }
                }
                animate={
                  prefersReducedMotion
                    ? { opacity: 1 }
                    : {
                        opacity: [0, 1, 1, 0],
                        y: [120, -20, -210, -340],
                        scale: [0.85, 1.04, 1, 0.9],
                      }
                }
                exit={{ opacity: 0 }}
                transition={{ duration: 3.9, ease: "easeOut" }}
                className="pointer-events-none fixed bottom-20 left-1/2 z-40 w-[90vw] max-w-sm -translate-x-1/2"
              >
                <div className="rounded-full border border-[#FFD166]/65 bg-[#1B1348]/85 px-5 py-3 text-center text-sm font-semibold text-[#FFFBF0] shadow-[0_0_32px_rgba(255,209,102,0.55)] backdrop-blur-xl">
                  <span className="mr-1.5" aria-hidden="true">
                    🏮
                  </span>
                  <span>{trimmedManifest}</span>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Test Mode Floating Top Banner */}
          <div className="w-full max-w-xl flex justify-center min-h-[38px]">
            {isTestMode && (
              <motion.div
                initial={prefersReducedMotion ? false : { y: -14, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                className="pointer-events-auto inline-flex flex-wrap items-center justify-center gap-3 rounded-full border border-[#FFD166]/45 bg-[#120E36]/78 px-4 py-2 text-xs sm:text-sm font-semibold text-[#FFFBF0] shadow-[0_12px_36px_rgba(5,3,20,0.45)] backdrop-blur-xl"
              >
                <span className="inline-flex items-center gap-1.5 font-bold text-[#FFD166]">
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  <span>Đang xem trước Giao thừa</span>
                </span>
                <button
                  type="button"
                  onClick={handleExitTestMode}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#FFD166] px-3 py-1 text-xs font-extrabold text-[#120E36] hover:bg-[#ffe18c] transition-colors"
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Quay lại giờ thực tế</span>
                </button>
              </motion.div>
            )}
          </div>

          {/* Center 3D-Tilt Greeting Card + Switcher + Actions */}
          <main className="my-4 flex w-full max-w-xl flex-col items-center gap-4 sm:gap-5">
            <div className="text-center select-none">
              <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-[#FFFBF0] drop-shadow-[0_4px_24px_rgba(0,0,0,0.55)]">
                Chúc Mừng Năm Mới 2027
              </h1>
            </div>

            {/* Interactive 3D-Tilt Perspective Card */}
            <div
              className="pointer-events-auto w-full"
              style={{ perspective: "1200px" }}
            >
              <motion.article
                onPointerMove={handleCardPointerMove}
                onPointerLeave={handleCardPointerLeave}
                initial={
                  prefersReducedMotion
                    ? false
                    : { scale: 0.92, opacity: 0, y: 20 }
                }
                animate={{
                  scale: 1,
                  opacity: 1,
                  y: 0,
                  rotateX: cardTilt.rx,
                  rotateY: cardTilt.ry,
                }}
                transition={{
                  scale: { type: "spring", stiffness: 260, damping: 24 },
                  opacity: { duration: 0.4 },
                  rotateX: { type: "spring", stiffness: 220, damping: 22 },
                  rotateY: { type: "spring", stiffness: 220, damping: 22 },
                }}
                style={{ transformStyle: "preserve-3d" }}
                className={cn(
                  `frame-${activeFrame}`,
                  "relative w-full overflow-hidden rounded-[28px] p-6 sm:p-9 text-center transition-colors duration-300"
                )}
              >
                {/* Dynamic Specular Glass Sheen reacting to pointer */}
                {!prefersReducedMotion && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 opacity-65 transition-opacity duration-300"
                    style={{
                      background: `radial-gradient(circle at ${cardTilt.gx}% ${cardTilt.gy}%, rgba(255,255,255,0.22), transparent 55%)`,
                    }}
                  />
                )}

                <div className="relative z-10">
                  {/* Top Row: Seal Stamp */}
                  <div className="flex items-start justify-between gap-3">
                    <span
                      className={cn(
                        "text-xs font-bold tracking-wide",
                        isDarkFrame
                          ? "text-[#FFD166]"
                          : isCeramicFrame
                            ? "text-[#1D4E89]"
                            : "text-[#E63946]"
                      )}
                    >
                      Thiệp Khai Xuân
                    </span>

                    <div
                      className={cn(
                        "inline-flex flex-col items-center justify-center rounded-md border-2 px-2.5 py-1.5 font-mono text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider leading-tight -rotate-3 select-none",
                        isDarkFrame
                          ? "border-[#FFD166] bg-[#C1121F] text-[#FFD166]"
                          : "border-[#C1121F] bg-[#C1121F]/10 text-[#C1121F]"
                      )}
                    >
                      <span>Đinh Mùi</span>
                      <span>2027</span>
                    </div>
                  </div>

                  {/* Calligraphy Word */}
                  <div className="my-3.5 sm:my-5 flex justify-center">
                    <div
                      className={cn(
                        "flex h-24 w-24 sm:h-32 sm:w-32 items-center justify-center rounded-full border border-dashed",
                        isDarkFrame
                          ? "border-[#FFD166]/65 bg-[#FFD166]/10"
                          : isCeramicFrame
                            ? "border-[#1D4E89]/40 bg-[#1D4E89]/6"
                            : "border-[#E63946]/45 bg-[#FFB703]/16"
                      )}
                    >
                      <span
                        className={cn(
                          "font-calligraphy text-6xl sm:text-7xl font-bold leading-none select-none",
                          isDarkFrame
                            ? "text-[#FFD166]"
                            : isCeramicFrame
                              ? "text-[#1D4E89]"
                              : "text-[#E63946]"
                        )}
                      >
                        {data.calligraphyWord}
                      </span>
                    </div>
                  </div>

                  {/* Owner Wish OR Sealed Lock Box */}
                  {wishIsSealed ? (
                    <div
                      className={cn(
                        "mx-auto max-w-md rounded-2xl border border-dashed p-4 sm:p-5 space-y-2",
                        isDarkFrame
                          ? "border-[#FFD166]/55 bg-black/25 text-[#FFF6DC]"
                          : "border-[#E63946]/45 bg-white/75 text-[#231F20]"
                      )}
                    >
                      <div className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#E63946] text-[#FFFBF0]">
                        <Lock className="h-4 w-4" aria-hidden="true" />
                      </div>
                      <p className="font-display text-base font-extrabold">
                        Lời chúc thật sẽ tự mở khóa đúng 00:00 Giao thừa 06/02/2027!
                      </p>
                      <p
                        className={cn(
                          "text-xs leading-relaxed",
                          isDarkFrame ? "text-[#F3D9A4]" : "text-[#5C534E]"
                        )}
                      >
                        Bạn vẫn có thể ngắm pháo hoa 3D, đổi khung thiệp và rút
                        quẻ Bói Kiều đầu năm nhé.
                      </p>
                    </div>
                  ) : (
                    <div className="mx-auto max-w-md space-y-3">
                      <p className="whitespace-pre-line text-sm sm:text-base font-medium leading-relaxed">
                        {data.newYearWish}
                      </p>
                      <p
                        className={cn(
                          "font-display text-sm sm:text-base font-bold",
                          isDarkFrame
                            ? "text-[#FFD166]"
                            : isCeramicFrame
                              ? "text-[#1D4E89]"
                              : "text-[#E63946]"
                        )}
                      >
                        — Thân gửi từ {data.ownerName} —
                      </p>
                    </div>
                  )}

                  {/* Archetype Special Blessing Seal */}
                  <div className="mt-4 flex flex-col items-center gap-1.5">
                    <span
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1 text-xs font-bold",
                        isDarkFrame
                          ? "border-[#FFD166]/65 bg-[#FFD166]/16 text-[#FFD166]"
                          : isCeramicFrame
                            ? "border-[#1D4E89]/40 bg-[#1D4E89]/10 text-[#1D4E89]"
                            : "border-[#C1121F]/35 bg-[#C1121F]/10 text-[#C1121F]"
                      )}
                    >
                      <span aria-hidden="true">{activeArchetypeInfo.emoji}</span>
                      <span>{activeArchetypeInfo.sealTitle}</span>
                    </span>
                    <p
                      className={cn(
                        "max-w-md text-xs italic leading-relaxed",
                        isDarkFrame
                          ? "text-[#F3D9A4]"
                          : isCeramicFrame
                            ? "text-[#16325B]/85"
                            : "text-[#5C534E]"
                      )}
                    >
                      {activeArchetypeInfo.prophecy}
                    </p>
                  </div>

                  {/* Optional Launched Manifest Badge */}
                  {trimmedManifest.length > 0 && (
                    <div className="mt-4 flex justify-center">
                      <div
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1 text-xs font-semibold max-w-full",
                          isDarkFrame
                            ? "border-[#FFD166]/55 bg-[#FFD166]/14 text-[#FFD166]"
                            : isCeramicFrame
                              ? "border-[#1D4E89]/35 bg-[#1D4E89]/10 text-[#16325B]"
                              : "border-[#E63946]/35 bg-[#FFB703]/18 text-[#231F20]"
                        )}
                      >
                        <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span className="truncate">
                          Ước nguyện 2027: “{trimmedManifest}”
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              </motion.article>
            </div>

            {/* 4-Material Frame Switcher Glass Bar */}
            <div className="pointer-events-auto w-full rounded-[24px] border border-[#FFD166]/25 bg-[#120E36]/70 p-3.5 text-center backdrop-blur-xl">
              <div className="flex flex-wrap items-center justify-center gap-2">
                {FRAME_OPTIONS.map((frame) => {
                  const unlocked = allFramesUnlocked || frame.id === data.cardFrame;
                  const isSelected = activeFrame === frame.id;
                  return (
                    <button
                      key={frame.id}
                      type="button"
                      onClick={() => handleSelectFrame(frame.id)}
                      aria-pressed={isSelected}
                      className={cn(
                        "inline-flex cursor-pointer items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs sm:text-sm font-bold transition-all",
                        isSelected
                          ? "border-[#FFD166] bg-[#FFD166] text-[#120E36] shadow-[0_0_18px_rgba(255,209,102,0.45)]"
                          : unlocked
                            ? "border-white/25 bg-white/10 text-[#FFFBF0] hover:border-[#FFD166]/70 hover:bg-white/18"
                            : "border-white/12 bg-white/5 text-[#E2D9F3]/55"
                      )}
                    >
                      <span
                        className="h-3 w-3 rounded-full border shrink-0"
                        style={{
                          backgroundColor: frame.swatchBg,
                          borderColor: frame.swatchBorder,
                        }}
                        aria-hidden="true"
                      />
                      <span>{frame.label}</span>
                      {!unlocked && (
                        <Lock className="h-3 w-3 opacity-80" aria-hidden="true" />
                      )}
                    </button>
                  );
                })}
              </div>
              <p
                className={cn(
                  "mt-2 text-xs font-medium transition-colors",
                  allFramesUnlocked
                    ? "text-[#FFD166]"
                    : lockedHintPulse
                      ? "text-[#FF4D5A] font-bold"
                      : "text-[#E2D9F3]/80"
                )}
              >
                {allFramesUnlocked
                  ? "✨ Đã mở khóa trọn bộ 4 chất liệu thiệp dân gian!"
                  : `Nhặt đủ 4/4 món vào Cốp xe để mở thêm khung (${collectedRoadCount}/4)`}
              </p>
            </div>

            {/* Finale Action Buttons */}
            <div className="pointer-events-auto grid w-full grid-cols-1 sm:grid-cols-3 gap-2.5">
              <motion.button
                type="button"
                onClick={() => setIsLuckyDrawOpen(true)}
                whileHover={prefersReducedMotion ? undefined : { y: -2 }}
                whileTap={prefersReducedMotion ? undefined : { scale: 0.97 }}
                className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[#FFD166] px-4 py-3.5 text-sm font-extrabold text-[#120E36] shadow-[0_10px_28px_rgba(255,209,102,0.35)] hover:bg-[#ffe18c] transition-colors"
              >
                <Wand2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Bói Kiều Đinh Mùi 2027</span>
              </motion.button>

              <motion.button
                type="button"
                onClick={handleShareCard}
                whileHover={prefersReducedMotion ? undefined : { y: -2 }}
                whileTap={prefersReducedMotion ? undefined : { scale: 0.97 }}
                className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-2xl border border-[#FFD166]/45 bg-[#1D154E]/78 px-4 py-3.5 text-sm font-bold text-[#FFFBF0] backdrop-blur-xl hover:bg-[#2B1D6E]/90 transition-colors"
              >
                <Share2
                  className="h-4 w-4 shrink-0 text-[#FFD166]"
                  aria-hidden="true"
                />
                <span>Chia sẻ / Gửi thiệp</span>
              </motion.button>

              <Link
                href="/create"
                className="inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#FF4D5A] to-[#FF6B2B] px-4 py-3.5 text-sm font-extrabold text-[#FFFBF0] shadow-[0_10px_28px_rgba(255,77,90,0.35)] hover:brightness-105 transition-all text-center"
              >
                <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Tạo bản Recap của riêng bạn</span>
              </Link>
            </div>
          </main>

          {/* Bottom Interactive 3D Sky Cue */}
          <p className="select-none text-xs font-medium text-[#E2D9F3]/75">
            Chạm vào khoảng trống bầu trời đêm để bắn thêm pháo hoa 3D ✨
          </p>
        </div>
      )}

      {/* ================= FINAL CLIMAX OVERLAY (1..10s real OR 1..5s test) ================= */}
      <AnimatePresence>
        {climaxSecond !== null && (
          <motion.div
            key="climax-countdown-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            role="status"
            aria-live="assertive"
            className="pointer-events-auto fixed inset-0 z-[65] flex flex-col items-center justify-center bg-[#0D0A2B]/86 p-6 text-center backdrop-blur-md select-none"
          >
            <span className="rounded-full border border-[#FFD166]/50 bg-[#1A1446]/80 px-4 py-1.5 text-xs sm:text-sm font-bold text-[#FFD166]">
              {isTestCountdown
                ? "Chạy thử Giao thừa Đinh Mùi 2027"
                : "Đếm ngược Giao thừa Đinh Mùi 2027"}
            </span>

            <div className="my-4 flex h-44 sm:h-56 items-center justify-center">
              <AnimatePresence mode="popLayout">
                <motion.span
                  key={climaxSecond}
                  initial={
                    prefersReducedMotion
                      ? { opacity: 0 }
                      : { scale: 0.4, opacity: 0, y: 24 }
                  }
                  animate={
                    prefersReducedMotion
                      ? { opacity: 1 }
                      : { scale: 1, opacity: 1, y: 0 }
                  }
                  exit={
                    prefersReducedMotion
                      ? { opacity: 0 }
                      : { scale: 1.45, opacity: 0 }
                  }
                  transition={{ type: "spring", stiffness: 360, damping: 20 }}
                  className="font-mono text-[8.5rem] sm:text-[11.5rem] font-extrabold leading-none text-[#FFD166] tabular-nums drop-shadow-[0_10px_34px_rgba(255,209,102,0.55)]"
                >
                  {climaxSecond}
                </motion.span>
              </AnimatePresence>
            </div>

            <p className="font-display text-lg sm:text-2xl font-bold text-[#FFFBF0]/90">
              Chuẩn bị ngắm bầu trời pháo hoa 3D rực rỡ nhé! 🎆
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ================= GOLDEN FLASH TRANSITION (2026 -> 2027) ================= */}
      <AnimatePresence>
        {isGoldenFlashing && (
          <motion.div
            key="golden-flash"
            initial={{ opacity: 0 }}
            animate={
              prefersReducedMotion
                ? { opacity: [0, 0.85, 0] }
                : { opacity: [0, 1, 0.92, 0] }
            }
            exit={{ opacity: 0 }}
            transition={{ duration: 0.76, ease: "easeInOut" }}
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 z-[80] bg-[radial-gradient(circle_at_center,#FFFBF0_0%,#FFD166_45%,#FF6B2B_82%,#1A1446_100%)]"
          />
        )}
      </AnimatePresence>

      {/* ================= PAGINATED GLASS ALBUM DRAWER (Handles 500+ Locket Photos Smoothly) ================= */}
      <AnimatePresence>
        {isAlbumOpen && (
          <motion.div
            key="album-drawer-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={(e) => {
              if (e.target === e.currentTarget) setIsAlbumOpen(false);
            }}
            role="dialog"
            aria-modal="true"
            aria-label="Album ảnh Bính Ngọ 2026"
            className="pointer-events-auto fixed inset-0 z-[68] flex justify-end bg-[#120E30]/55 backdrop-blur-sm"
          >
            <motion.aside
              initial={prefersReducedMotion ? { opacity: 0 } : { x: "100%" }}
              animate={{ opacity: 1, x: 0 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { x: "100%" }}
              transition={{ type: "spring", stiffness: 320, damping: 32 }}
              className="flex h-full w-full max-w-lg flex-col border-l border-white/30 bg-[#FFFBF0]/94 text-[#231F20] shadow-[0_0_60px_rgba(10,6,30,0.35)] backdrop-blur-2xl"
            >
              {/* Drawer Header */}
              <div className="flex items-center justify-between border-b border-[#231F20]/10 px-5 py-4">
                <div>
                  <h2 className="font-display text-xl font-extrabold text-[#231F20]">
                    Album hành trình ({stats.totalMoments} ảnh)
                  </h2>
                  <p className="text-xs text-[#5C534E]">
                    Chạm bất kỳ ảnh nào để phóng to, lật ghi chú hoặc tìm báu vật ẩn
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsAlbumOpen(false)}
                  aria-label="Đóng Album"
                  className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-[#231F20]/12 bg-white text-[#5C534E] hover:bg-[#E63946] hover:text-white transition-colors"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              {/* Season Filter Tabs */}
              <div className="flex flex-wrap items-center gap-1.5 border-b border-[#231F20]/8 px-5 py-3">
                <button
                  type="button"
                  onClick={() => {
                    setAlbumSeasonFilter("all");
                    setAlbumVisibleCount(ALBUM_PAGE_SIZE);
                  }}
                  className={cn(
                    "cursor-pointer rounded-full px-3 py-1 text-xs font-bold transition-colors",
                    albumSeasonFilter === "all"
                      ? "bg-[#231F20] text-[#FFFBF0]"
                      : "bg-[#231F20]/6 text-[#5C534E] hover:bg-[#231F20]/12"
                  )}
                >
                  Tất cả ({allMoments.length})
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
                      "cursor-pointer rounded-full px-3 py-1 text-xs font-bold transition-colors",
                      albumSeasonFilter === ch.id
                        ? "bg-[#E63946] text-[#FFFBF0]"
                        : "bg-[#231F20]/6 text-[#5C534E] hover:bg-[#231F20]/12"
                    )}
                  >
                    {JOURNEY_WAYPOINTS.find((w) => w.id === ch.id)?.label ??
                      ch.id}{" "}
                    ({ch.moments.length})
                  </button>
                ))}
              </div>

              {/* Jump to Season in 3D World */}
              {albumSeasonFilter !== "all" && era === "2026" && (
                <div className="px-5 pt-3">
                  <button
                    type="button"
                    onClick={() => {
                      const wp = JOURNEY_WAYPOINTS.find(
                        (w) => w.id === albumSeasonFilter
                      );
                      setIsAlbumOpen(false);
                      if (wp) handleJumpToProgress(wp.t);
                    }}
                    className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#E63946]/25 bg-[#FFF4DA] px-4 py-2 text-xs font-bold text-[#C1121F] hover:bg-[#FFE8BF] transition-colors"
                  >
                    <Car className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Lái xe 3D tới chặng này ngay</span>
                  </button>
                </div>
              )}

              {/* Paginated Grid */}
              <div className="flex-1 overflow-y-auto p-5">
                {visibleAlbumMoments.length === 0 ? (
                  <div className="py-12 text-center text-sm text-[#5C534E]">
                    Chặng này chưa có khoảnh khắc nào.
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
                            setInspectedMoment(m);
                          }}
                          className="group relative aspect-square cursor-pointer overflow-hidden rounded-2xl border border-[#231F20]/10 bg-[#FFF4DA] text-left focus-visible:outline-2 focus-visible:outline-[#E63946]"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={m.imageUrl}
                            alt={m.caption || "Ảnh kỷ niệm"}
                            loading="lazy"
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                          />
                          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/65 via-black/25 to-transparent p-1.5">
                            <span className="block truncate font-mono text-[10px] font-medium text-white/90">
                              {formatVietnameseDate(m.takenAt).split("•")[0]?.trim()}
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
                          className="cursor-pointer rounded-full border border-[#231F20]/15 bg-white px-5 py-2 text-xs font-bold text-[#231F20] shadow-xs hover:bg-[#FFF4DA] transition-colors"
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

      {/* ================= SHARE COPY TOAST ================= */}
      <AnimatePresence>
        {shareToast && (
          <motion.div
            key="share-toast"
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            role="status"
            aria-live="polite"
            className="pointer-events-auto fixed bottom-6 left-1/2 z-[75] -translate-x-1/2 inline-flex items-center gap-2 rounded-full border border-[#FFD166]/55 bg-[#120E36]/92 px-5 py-2.5 text-xs sm:text-sm font-bold text-[#FFFBF0] shadow-[0_12px_32px_rgba(5,3,20,0.45)] backdrop-blur-xl"
          >
            <Check className="h-4 w-4 text-[#2EC4B6]" aria-hidden="true" />
            <span>{shareToast}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ================= 3D PHOTO INSPECTOR MODAL (Click any 3D Photo Monolith) ================= */}
      <PhotoInspectorModal
        moment={inspectedMoment}
        allMoments={allMoments}
        stats={stats}
        enableTrend2026={data.enableTrend2026}
        isHiddenEggCollected={hasHiddenEgg}
        onCollectHiddenEgg={() => handleCollectItem("quat-giay-to-he")}
        onSelectMoment={setInspectedMoment}
        onClose={() => setInspectedMoment(null)}
      />

      {/* ================= LUCKY DRAW MODAL (Bói Kiều + Quạt Giấy Thượng Cát) ================= */}
      <LuckyDrawModal
        open={isLuckyDrawOpen}
        onClose={() => setIsLuckyDrawOpen(false)}
        enableTrend2026={data.enableTrend2026}
        hasHiddenEgg={hasHiddenEgg}
      />
    </div>
  );
}
