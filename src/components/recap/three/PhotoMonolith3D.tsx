"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import type { Chapter, Moment, SeasonId } from "@/types/recap";
import type { RecapStats } from "@/lib/lunar-seasons";
import { formatVietnameseDate } from "@/lib/lunar-seasons";
import {
  computePhotoPlacement,
  type PhotoPlacement,
} from "@/components/recap/three/roadCurve";

export interface PhotoGallery3DProps {
  chapters: Chapter[];
  stats: RecapStats;
  curve: THREE.CatmullRomCurve3;
  progressRef: React.MutableRefObject<number>;
  enableTrend2026: boolean;
  onSelectMoment: (moment: Moment) => void;
}

interface PlacedMoment {
  moment: Moment;
  seasonId: SeasonId;
  placement: PhotoPlacement;
  indexGlobal: number;
  isLatest: boolean;
  isBusiest: boolean;
  isHiddenEgg: boolean;
}

const MAX_ACTIVE_SLABS = 20;

const LOCKET_PROXY_HOSTS = [
  "firebasestorage.googleapis.com",
  "storage.googleapis.com",
  "locketcamera.com",
  "googleusercontent.com",
];

function needsLocketProxy(url: string): boolean {
  if (!url.startsWith("http://") && !url.startsWith("https://")) return false;
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();
    return LOCKET_PROXY_HOSTS.some(
      (allowed) => host === allowed || host.endsWith(`.${allowed}`)
    );
  } catch {
    return false;
  }
}

function getYearMonthFromIso(isoDate: string): string | null {
  const formatted = formatVietnameseDate(isoDate);
  const match = formatted.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (!match) return null;
  return `${match[3]}-${match[2]}`;
}

function createPlaceholderTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, "#FFF9EE");
  grad.addColorStop(0.55, "#FDEBD2");
  grad.addColorStop(1, "#F8D7B2");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = "rgba(230, 57, 70, 0.24)";
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(128, 128, 40, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = "rgba(255, 183, 3, 0.5)";
  ctx.beginPath();
  ctx.arc(128, 128, 11, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Soft warm-gold anime drop-glow halo rendered cleanly behind each floating print */
function createDropGlowTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const grad = ctx.createRadialGradient(64, 64, 14, 64, 64, 62);
  grad.addColorStop(0, "rgba(255, 224, 130, 0.52)");
  grad.addColorStop(0.55, "rgba(255, 183, 3, 0.18)");
  grad.addColorStop(1, "rgba(255, 183, 3, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function PhotoSlab({
  item,
  fallbackTexture,
  dropGlowTexture,
  enableTrend2026,
  onSelectMoment,
}: {
  item: PlacedMoment;
  fallbackTexture: THREE.CanvasTexture | null;
  dropGlowTexture: THREE.CanvasTexture | null;
  enableTrend2026: boolean;
  onSelectMoment: (moment: Moment) => void;
}) {
  const groupRef = useRef<THREE.Group | null>(null);
  const rimMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const glowMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const [hovered, setHovered] = useState(false);
  const [loadedTexture, setLoadedTexture] = useState<THREE.Texture | null>(null);

  useEffect(() => {
    let disposed = false;
    let activeTexture: THREE.Texture | null = null;
    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin("anonymous");

    const applyTex = (tex: THREE.Texture) => {
      if (disposed) {
        tex.dispose();
        return;
      }
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.generateMipmaps = true;
      tex.anisotropy = 4;
      activeTexture = tex;
      setLoadedTexture(tex);
    };

    const loadDirect = () => {
      loader.load(item.moment.imageUrl, applyTex, undefined, () => {
        if (!disposed) setLoadedTexture(null);
      });
    };

    if (needsLocketProxy(item.moment.imageUrl)) {
      const proxied = `/api/locket/proxy-image?url=${encodeURIComponent(
        item.moment.imageUrl
      )}`;
      loader.load(proxied, applyTex, undefined, loadDirect);
    } else {
      loadDirect();
    }

    return () => {
      disposed = true;
      if (activeTexture) {
        activeTexture.dispose();
        activeTexture = null;
      }
    };
  }, [item.moment.imageUrl]);

  useEffect(() => {
    return () => {
      if (typeof document !== "undefined") {
        document.body.style.cursor = "auto";
      }
    };
  }, []);

  const baseY = item.placement.position[1];
  const phase = item.indexGlobal * 0.85;

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.getElapsedTime();

    if (groupRef.current) {
      const bob = Math.sin(t * 1.25 + phase) * 0.07;
      const targetY = baseY + bob + (hovered ? 0.28 : 0);
      groupRef.current.position.y = THREE.MathUtils.lerp(
        groupRef.current.position.y,
        targetY,
        1 - Math.exp(-9 * dt)
      );
      const targetScale = hovered ? 1.075 : 1;
      const nextScale = THREE.MathUtils.lerp(
        groupRef.current.scale.x,
        targetScale,
        1 - Math.exp(-10 * dt)
      );
      groupRef.current.scale.setScalar(nextScale);
    }

    if (rimMatRef.current) {
      const targetEmissive = hovered ? 0.78 : 0.22;
      rimMatRef.current.emissiveIntensity = THREE.MathUtils.lerp(
        rimMatRef.current.emissiveIntensity,
        targetEmissive,
        1 - Math.exp(-8 * dt)
      );
    }

    if (glowMatRef.current) {
      const targetOpacity = hovered ? 0.92 : 0.42;
      glowMatRef.current.opacity = THREE.MathUtils.lerp(
        glowMatRef.current.opacity,
        targetOpacity,
        1 - Math.exp(-8 * dt)
      );
    }
  });

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    onSelectMoment(item.moment);
  };

  const activeMap = loadedTexture ?? fallbackTexture ?? undefined;
  const hasSpecialAccent =
    item.isLatest ||
    item.isBusiest ||
    item.isHiddenEgg ||
    (enableTrend2026 && Boolean(item.moment.trendTag));

  return (
    <group
      ref={groupRef}
      position={item.placement.position}
      rotation={[0, item.placement.rotationY, 0]}
      onClick={handleClick}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
        document.body.style.cursor = "pointer";
      }}
      onPointerOut={() => {
        setHovered(false);
        document.body.style.cursor = "auto";
      }}
    >
      {/* Soft Anime Warm-Gold Drop-Glow Halo behind floating print */}
      {dropGlowTexture && (
        <mesh position={[0, -0.05, -0.09]}>
          <planeGeometry args={[3.75, 4.15]} />
          <meshBasicMaterial
            ref={glowMatRef}
            map={dropGlowTexture}
            transparent
            opacity={0.42}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
      )}

      {/* Sleek Ultra-Slim Brushed Gold Outer Gallery Edge */}
      <mesh castShadow receiveShadow>
        <boxGeometry args={[2.46, 2.84, 0.065]} />
        <meshStandardMaterial
          ref={rimMatRef}
          color="#F0C24B"
          metalness={0.72}
          roughness={0.24}
          emissive="#FFB703"
          emissiveIntensity={0.22}
        />
      </mesh>

      {/* Crisp Ivory Gallery Paper Print Mat */}
      <mesh position={[0, 0, 0.012]} castShadow receiveShadow>
        <boxGeometry args={[2.38, 2.76, 0.055]} />
        <meshStandardMaterial color="#FFFDF7" roughness={0.34} metalness={0.02} />
      </mesh>

      {/* Unobstructed 1:1 Hero Photo Print (0% overlay obstruction!) */}
      <mesh position={[0, 0.16, 0.044]}>
        <planeGeometry args={[2.16, 2.16]} />
        <meshBasicMaterial map={activeMap} toneMapped={false} />
      </mesh>

      {/* Subtle Warm Gold Lower Signature Hairline in Polaroid Chin */}
      <mesh position={[0, -1.14, 0.042]}>
        <boxGeometry args={[0.76, 0.024, 0.008]} />
        <meshStandardMaterial
          color={item.isLatest ? "#E63946" : "#EAB308"}
          metalness={0.68}
          roughness={0.25}
        />
      </mesh>

      {/* Back Face Delicate Wax Seal Medallion */}
      <mesh position={[0, 0, -0.036]} rotation={[0, Math.PI, 0]}>
        <circleGeometry args={[0.32, 24]} />
        <meshStandardMaterial
          color={item.isHiddenEgg ? "#FFD166" : "#E63946"}
          emissive={item.isHiddenEgg ? "#FFB703" : "#8B1E24"}
          emissiveIntensity={item.isHiddenEgg ? 0.55 : 0.14}
          metalness={0.48}
          roughness={0.32}
        />
      </mesh>

      {/* Delicate Floating Top Star Charm for Featured / Hidden Egg Moments (strictly outside photo) */}
      {hasSpecialAccent && (
        <mesh position={[0, 1.62, 0]} rotation={[0, Math.PI / 4, Math.PI / 4]}>
          <octahedronGeometry args={[0.115, 0]} />
          <meshStandardMaterial
            color={
              item.isHiddenEgg
                ? "#FFD166"
                : item.isLatest
                ? "#FF4D6D"
                : "#2EC4B6"
            }
            emissive={
              item.isHiddenEgg
                ? "#FFB703"
                : item.isLatest
                ? "#E63946"
                : "#1B998B"
            }
            emissiveIntensity={0.72}
            metalness={0.65}
            roughness={0.2}
          />
        </mesh>
      )}
    </group>
  );
}

export function PhotoGallery3D({
  chapters,
  stats,
  curve,
  progressRef,
  enableTrend2026,
  onSelectMoment,
}: PhotoGallery3DProps) {
  const fallbackTexture = useMemo(() => createPlaceholderTexture(), []);
  const dropGlowTexture = useMemo(() => createDropGlowTexture(), []);

  useEffect(() => {
    return () => {
      fallbackTexture?.dispose();
      dropGlowTexture?.dispose();
    };
  }, [fallbackTexture, dropGlowTexture]);

  // Flatten all moments deterministically along the curved boulevard
  const placedMoments = useMemo<PlacedMoment[]>(() => {
    const list: PlacedMoment[] = [];
    let globalIdx = 0;

    for (const chapter of chapters) {
      const total = chapter.moments.length;
      for (let i = 0; i < total; i++) {
        const moment = chapter.moments[i];
        const placement = computePhotoPlacement(chapter.id, i, total, curve);
        const ym = getYearMonthFromIso(moment.takenAt);

        list.push({
          moment,
          seasonId: chapter.id,
          placement,
          indexGlobal: globalIdx++,
          isLatest: stats.latestMomentId === moment.id,
          isBusiest:
            Boolean(stats.busiestMonth) &&
            stats.busiestMonthCount >= 2 &&
            ym === stats.busiestMonth,
          isHiddenEgg: stats.hiddenEggMomentId === moment.id,
        });
      }
    }

    list.sort((a, b) => a.placement.t - b.placement.t);
    return list;
  }, [chapters, curve, stats]);

  // Virtualized active window: keep at most 20 nearest prints mounted (60fps even with 500+ photos)
  const [windowStart, setWindowStart] = useState(0);
  const lastCenterRef = useRef(-1);

  useEffect(() => {
    lastCenterRef.current = -1;
    setWindowStart(0);
  }, [placedMoments.length]);

  useFrame(() => {
    const count = placedMoments.length;
    if (count <= MAX_ACTIVE_SLABS) return;

    const currentT = Math.max(0, Math.min(1, progressRef.current));

    let lo = 0;
    let hi = count - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (placedMoments[mid].placement.t < currentT) {
        lo = mid + 1;
      } else {
        hi = mid;
      }
    }

    const nearestIdx = lo;
    if (
      lastCenterRef.current === -1 ||
      Math.abs(nearestIdx - lastCenterRef.current) >= 2
    ) {
      lastCenterRef.current = nearestIdx;
      const half = Math.floor(MAX_ACTIVE_SLABS / 2);
      const nextStart = Math.max(
        0,
        Math.min(count - MAX_ACTIVE_SLABS, nearestIdx - half)
      );
      setWindowStart((prev) => (prev === nextStart ? prev : nextStart));
    }
  });

  const activeItems = useMemo(() => {
    if (placedMoments.length <= MAX_ACTIVE_SLABS) return placedMoments;
    return placedMoments.slice(windowStart, windowStart + MAX_ACTIVE_SLABS);
  }, [placedMoments, windowStart]);

  return (
    <group>
      {activeItems.map((item) => (
        <PhotoSlab
          key={item.moment.id}
          item={item}
          fallbackTexture={fallbackTexture}
          dropGlowTexture={dropGlowTexture}
          enableTrend2026={enableTrend2026}
          onSelectMoment={onSelectMoment}
        />
      ))}
    </group>
  );
}
