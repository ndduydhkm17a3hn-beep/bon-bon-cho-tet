"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import type { Moment } from "@/types/recap";
import type { RecapStats } from "@/lib/lunar-seasons";
import { formatVietnameseDate } from "@/lib/lunar-seasons";

export interface GiantPhotoGallery3DProps {
  moments: Moment[];
  page: number;
  stats: RecapStats;
  enableTrend2026: boolean;
  onSelectMoment: (moment: Moment) => void;
}

const GALLERY_PAGE_SIZE = 16;
const GALLERY_CENTER: readonly [number, number, number] = [22, 0, 24];
// Arc faces inward toward approaching spawn (14, 0, 18) & island center (0, 0, 0)
const GALLERY_BASE_FACING_ANGLE = Math.atan2(-22, -24);
const ARC_RADIUS = 13.0;
const ARC_SPAN = Math.PI * 0.82; // Sweeping ~148° 2-tier curved cinema amphitheater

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
  grad.addColorStop(1, "#F7D3A8");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = "rgba(230, 57, 70, 0.25)";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(128, 128, 42, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = "rgba(255, 183, 3, 0.55)";
  ctx.beginPath();
  ctx.arc(128, 128, 12, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createDropGlowTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const grad = ctx.createRadialGradient(64, 64, 14, 64, 64, 62);
  grad.addColorStop(0, "rgba(255, 224, 130, 0.55)");
  grad.addColorStop(0.55, "rgba(255, 183, 3, 0.2)");
  grad.addColorStop(1, "rgba(255, 183, 3, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface CinemaScreenProps {
  moment: Moment;
  position: [number, number, number];
  rotationY: number;
  phase: number;
  isFeatured: boolean;
  isHiddenEgg: boolean;
  isLatest: boolean;
  fallbackTexture: THREE.CanvasTexture | null;
  dropGlowTexture: THREE.CanvasTexture | null;
  onSelectMoment: (moment: Moment) => void;
}

function GiantCinemaScreen({
  moment,
  position,
  rotationY,
  phase,
  isFeatured,
  isHiddenEgg,
  isLatest,
  fallbackTexture,
  dropGlowTexture,
  onSelectMoment,
}: CinemaScreenProps) {
  const groupRef = useRef<THREE.Group | null>(null);
  const rimMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const glowMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const [hovered, setHovered] = useState(false);
  const [loadedTexture, setLoadedTexture] = useState<THREE.Texture | null>(null);

  useEffect(() => {
    let disposed = false;
    let activeTex: THREE.Texture | null = null;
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
      activeTex = tex;
      setLoadedTexture(tex);
    };

    const loadDirect = () => {
      loader.load(moment.imageUrl, applyTex, undefined, () => {
        if (!disposed) setLoadedTexture(null);
      });
    };

    if (needsLocketProxy(moment.imageUrl)) {
      const proxied = `/api/locket/proxy-image?url=${encodeURIComponent(
        moment.imageUrl
      )}`;
      loader.load(proxied, applyTex, undefined, loadDirect);
    } else {
      loadDirect();
    }

    return () => {
      disposed = true;
      if (activeTex) {
        activeTex.dispose();
        activeTex = null;
      }
    };
  }, [moment.imageUrl]);

  useEffect(() => {
    return () => {
      if (typeof document !== "undefined") {
        document.body.style.cursor = "auto";
      }
    };
  }, []);

  const baseY = position[1];

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.getElapsedTime();

    if (groupRef.current) {
      const bob = Math.sin(t * 1.15 + phase) * 0.09;
      const targetY = baseY + bob + (hovered ? 0.36 : 0);
      groupRef.current.position.y = THREE.MathUtils.lerp(
        groupRef.current.position.y,
        targetY,
        1 - Math.exp(-8.5 * dt)
      );
      const targetScale = hovered ? 1.07 : 1;
      const nextScale = THREE.MathUtils.lerp(
        groupRef.current.scale.x,
        targetScale,
        1 - Math.exp(-9.5 * dt)
      );
      groupRef.current.scale.setScalar(nextScale);
    }

    if (rimMatRef.current) {
      rimMatRef.current.emissiveIntensity = THREE.MathUtils.lerp(
        rimMatRef.current.emissiveIntensity,
        hovered ? 0.95 : 0.28,
        1 - Math.exp(-8 * dt)
      );
    }

    if (glowMatRef.current) {
      glowMatRef.current.opacity = THREE.MathUtils.lerp(
        glowMatRef.current.opacity,
        hovered ? 0.92 : 0.4,
        1 - Math.exp(-8 * dt)
      );
    }
  });

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    onSelectMoment(moment);
  };

  const activeMap = loadedTexture ?? fallbackTexture ?? undefined;

  return (
    <group
      ref={groupRef}
      position={position}
      rotation={[0, rotationY, 0]}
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
      {/* Warm Gold Drop-Glow Halo behind Huge Screen */}
      {dropGlowTexture && (
        <mesh position={[0, 0, -0.18]}>
          <planeGeometry args={[6.4, 6.6]} />
          <meshBasicMaterial
            ref={glowMatRef}
            map={dropGlowTexture}
            transparent
            opacity={0.4}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
      )}

      {/* Brushed-Gold Monumental Cinema Frame (5.05m × 5.25m outer) */}
      <mesh castShadow receiveShadow>
        <boxGeometry args={[5.05, 5.25, 0.16]} />
        <meshStandardMaterial
          ref={rimMatRef}
          color="#F0C24B"
          metalness={0.78}
          roughness={0.22}
          emissive="#FFB703"
          emissiveIntensity={0.28}
        />
      </mesh>

      {/* Warm Ivory Gallery Mat Backing */}
      <mesh position={[0, 0, 0.03]}>
        <boxGeometry args={[4.86, 5.06, 0.12]} />
        <meshStandardMaterial color="#FFFDF7" roughness={0.34} />
      </mesh>

      {/* HUGE Unobstructed 4.6m × 4.6m Hero Photo Screen */}
      <mesh position={[0, 0.08, 0.098]}>
        <planeGeometry args={[4.6, 4.6]} />
        <meshBasicMaterial map={activeMap} toneMapped={false} />
      </mesh>

      {/* Signature Gold / Crimson Accent Hairline below Photo */}
      <mesh position={[0, -2.35, 0.095]}>
        <boxGeometry args={[1.6, 0.055, 0.02]} />
        <meshStandardMaterial
          color={isLatest ? "#E63946" : "#EAB308"}
          metalness={0.7}
          roughness={0.24}
        />
      </mesh>

      {/* Featured / Secret Egg Floating Star Jewel cleanly above top frame */}
      {isFeatured && (
        <mesh position={[0, 2.95, 0]} rotation={[0, Math.PI / 4, Math.PI / 4]}>
          <octahedronGeometry args={[0.24, 0]} />
          <meshStandardMaterial
            color={
              isHiddenEgg
                ? "#FFD166"
                : isLatest
                ? "#FF4D6D"
                : "#2EC4B6"
            }
            emissive={
              isHiddenEgg
                ? "#FFB703"
                : isLatest
                ? "#E63946"
                : "#1B998B"
            }
            emissiveIntensity={0.8}
            metalness={0.68}
            roughness={0.2}
          />
        </mesh>
      )}
    </group>
  );
}

export function GiantPhotoGallery3D({
  moments,
  page,
  stats,
  enableTrend2026,
  onSelectMoment,
}: GiantPhotoGallery3DProps) {
  const fallbackTexture = useMemo(() => createPlaceholderTexture(), []);
  const dropGlowTexture = useMemo(() => createDropGlowTexture(), []);

  useEffect(() => {
    return () => {
      fallbackTexture?.dispose();
      dropGlowTexture?.dispose();
    };
  }, [fallbackTexture, dropGlowTexture]);

  const pageMoments = useMemo(() => {
    if (moments.length === 0) return [];
    const safePage = Math.max(
      0,
      Math.min(Math.floor((moments.length - 1) / GALLERY_PAGE_SIZE), page)
    );
    const start = safePage * GALLERY_PAGE_SIZE;
    return moments.slice(start, start + GALLERY_PAGE_SIZE);
  }, [moments, page]);

  // Lay out up to 16 HUGE 4.6m × 4.6m screens in a grand 2-tier curved amphitheater arc
  const screenPlacements = useMemo(() => {
    const count = pageMoments.length;
    const bottomCount = Math.min(8, count);
    const topCount = Math.max(0, count - 8);

    return pageMoments.map((moment, idx) => {
      const isUpper = idx >= 8;
      const tierIdx = isUpper ? idx - 8 : idx;
      const tierTotal = isUpper ? topCount : bottomCount;

      const ratio = tierTotal <= 1 ? 0.5 : tierIdx / (tierTotal - 1);
      // Place screens along the back half of the circle (opposite the player approach vector)
      const backCenterAngle = GALLERY_BASE_FACING_ANGLE + Math.PI;
      const angle = backCenterAngle + (ratio - 0.5) * ARC_SPAN;

      const radius = isUpper ? ARC_RADIUS + 0.85 : ARC_RADIUS;
      const lx = Math.sin(angle) * radius;
      const lz = Math.cos(angle) * radius;
      const ly = isUpper ? 8.4 : 3.2;

      // Face directly inward toward the gallery pavilion center (where the player drives in!)
      const rotY = Math.atan2(-lx, -lz);

      const ym = getYearMonthFromIso(moment.takenAt);
      const isLatest = stats.latestMomentId === moment.id;
      const isBusiest =
        Boolean(stats.busiestMonth) &&
        stats.busiestMonthCount >= 2 &&
        ym === stats.busiestMonth;
      const isHiddenEgg = stats.hiddenEggMomentId === moment.id;
      const isFeatured =
        isLatest ||
        isBusiest ||
        isHiddenEgg ||
        (enableTrend2026 && Boolean(moment.trendTag));

      return {
        moment,
        position: [lx, ly, lz] as [number, number, number],
        rotationY: rotY,
        phase: idx * 0.65,
        isFeatured,
        isHiddenEgg,
        isLatest,
      };
    });
  }, [pageMoments, stats, enableTrend2026]);

  return (
    <group position={[GALLERY_CENTER[0], GALLERY_CENTER[1], GALLERY_CENTER[2]]}>
      {/* Grand Circular Pavilion Floor & Illuminated Gold Arc Trim */}
      <mesh position={[0, 0.04, 0]} receiveShadow>
        <cylinderGeometry args={[14.8, 15.6, 0.12, 48]} />
        <meshStandardMaterial
          color="#30283D"
          roughness={0.22}
          metalness={0.28}
        />
      </mesh>
      <mesh position={[0, 0.12, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[13.8, 14.5, 48]} />
        <meshStandardMaterial
          color="#FFB703"
          emissive="#FFB703"
          emissiveIntensity={0.45}
          metalness={0.78}
          roughness={0.24}
        />
      </mesh>

      {/* Warm Gallery Overhead Key Light */}
      <pointLight
        position={[0, 8.5, 0]}
        color="#FFF1D0"
        intensity={55}
        distance={32}
        decay={2}
      />

      {/* 2-Tier Curved Arc of 16 HUGE 4.6m × 4.6m Luminous 3D Photo Screens */}
      {screenPlacements.map((s) => (
        <GiantCinemaScreen
          key={s.moment.id}
          moment={s.moment}
          position={s.position}
          rotationY={s.rotationY}
          phase={s.phase}
          isFeatured={s.isFeatured}
          isHiddenEgg={s.isHiddenEgg}
          isLatest={s.isLatest}
          fallbackTexture={fallbackTexture}
          dropGlowTexture={dropGlowTexture}
          onSelectMoment={onSelectMoment}
        />
      ))}
    </group>
  );
}
