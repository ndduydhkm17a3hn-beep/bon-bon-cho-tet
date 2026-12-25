"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import type { Moment } from "@/types/recap";

export interface LanternPhotoRibbonProps {
  moments: Moment[];
  progressRef: React.MutableRefObject<number>;
  visible?: boolean;
  onSelectMoment: (moment: Moment) => void;
  onFocusIndexChange?: (index: number) => void;
}

export const PHOTO_START_Z = -18;
export const PHOTO_STEP_Z = 13.5;
const ACTIVE_WINDOW_SIZE = 14;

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

export function getRibbonEndZ(momentCount: number): number {
  const lastPhotoZ =
    momentCount > 0 ? PHOTO_START_Z - (momentCount - 1) * PHOTO_STEP_Z : -10;
  return lastPhotoZ - 26;
}

function createSilkPlaceholderTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, "#141018");
  grad.addColorStop(0.55, "#1E151C");
  grad.addColorStop(1, "#0E0B12");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = "rgba(156, 130, 83, 0.32)";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(22, 22, 212, 212);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWarmHaloTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  // Soft gallery tungsten wall-wash aura (subtle & photographic, not neon)
  const grad = ctx.createRadialGradient(64, 64, 18, 64, 64, 62);
  grad.addColorStop(0, "rgba(244, 210, 152, 0.36)");
  grad.addColorStop(0.52, "rgba(196, 138, 78, 0.11)");
  grad.addColorStop(1, "rgba(196, 138, 78, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface SharedFrameGeometries {
  frameGeom: THREE.BoxGeometry;
  matteGeom: THREE.PlaneGeometry;
  backingGeom: THREE.BoxGeometry;
  photoGeom: THREE.PlaneGeometry;
  haloGeom: THREE.PlaneGeometry;
}

function GalleryPhotoFrame({
  moment,
  index,
  geoms,
  placeholderTexture,
  haloTexture,
  onSelectMoment,
}: {
  moment: Moment;
  index: number;
  geoms: SharedFrameGeometries;
  placeholderTexture: THREE.CanvasTexture | null;
  haloTexture: THREE.CanvasTexture | null;
  onSelectMoment: (moment: Moment) => void;
}) {
  const groupRef = useRef<THREE.Group | null>(null);
  const frameMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const photoMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const haloMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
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

  // Gentle flowing S-curve alternating left/right over the Mirror Lake
  const side = index % 2 === 0 ? -1 : 1;
  const x = side * 2.3 + Math.sin(index * 0.65) * 0.35;
  const baseY = 2.45;
  const z = PHOTO_START_Z - index * PHOTO_STEP_Z;
  const rotationY = -side * 0.16;
  const phase = index * 0.78;

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const elapsed = state.clock.getElapsedTime();

    if (groupRef.current) {
      const bob = Math.sin(elapsed * 0.85 + phase) * 0.065;
      const targetY = baseY + bob + (hovered ? 0.2 : 0);
      groupRef.current.position.y = THREE.MathUtils.lerp(
        groupRef.current.position.y,
        targetY,
        1 - Math.exp(-8 * dt)
      );
      const targetScale = hovered ? 1.045 : 1;
      const nextScale = THREE.MathUtils.lerp(
        groupRef.current.scale.x,
        targetScale,
        1 - Math.exp(-9 * dt)
      );
      groupRef.current.scale.setScalar(nextScale);
    }

    if (frameMatRef.current) {
      frameMatRef.current.emissiveIntensity = THREE.MathUtils.lerp(
        frameMatRef.current.emissiveIntensity,
        hovered ? 0.38 : 0.08,
        1 - Math.exp(-8 * dt)
      );
    }

    if (photoMatRef.current) {
      // Subtle gallery spotlight lift on hover without exceeding HDR bloom threshold
      photoMatRef.current.emissiveIntensity = THREE.MathUtils.lerp(
        photoMatRef.current.emissiveIntensity,
        hovered ? 0.72 : 0.58,
        1 - Math.exp(-8 * dt)
      );
    }

    if (haloMatRef.current) {
      haloMatRef.current.opacity = THREE.MathUtils.lerp(
        haloMatRef.current.opacity,
        hovered ? 0.44 : 0.14,
        1 - Math.exp(-8 * dt)
      );
    }
  });

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    onSelectMoment(moment);
  };

  const activeMap = loadedTexture ?? placeholderTexture ?? undefined;

  return (
    <group
      ref={groupRef}
      position={[x, baseY, z]}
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
      {/* Subtle Warm Tungsten Gallery Wall-Wash Behind Frame */}
      {haloTexture && (
        <mesh geometry={geoms.haloGeom} position={[0, 0, -0.14]}>
          <meshBasicMaterial
            ref={haloMatRef}
            map={haloTexture}
            transparent
            opacity={0.14}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
      )}

      {/* Razor-Thin Brushed Dark-Bronze / Champagne Gallery Frame (3.92m × 3.92m) */}
      <mesh geometry={geoms.frameGeom}>
        <meshStandardMaterial
          ref={frameMatRef}
          color="#9C8253"
          metalness={0.88}
          roughness={0.22}
          emissive="#6B5028"
          emissiveIntensity={0.08}
        />
      </mesh>

      {/* Deep Velvet-Obsidian Gallery Backing */}
      <mesh geometry={geoms.backingGeom} position={[0, 0, -0.014]}>
        <meshStandardMaterial color="#0D0B12" roughness={0.92} />
      </mesh>

      {/* Subtle Warm Archival Museum Matte Border */}
      <mesh geometry={geoms.matteGeom} position={[0, 0, 0.032]}>
        <meshStandardMaterial
          color="#D9D0C1"
          roughness={0.86}
          metalness={0.02}
          emissive="#3A332A"
          emissiveIntensity={0.28}
        />
      </mesh>

      {/* Illuminated Fine-Art 3.74m × 3.74m Photograph (catches gallery light & firework flashes) */}
      <mesh geometry={geoms.photoGeom} position={[0, 0, 0.04]}>
        <meshStandardMaterial
          ref={photoMatRef}
          map={activeMap}
          emissiveMap={activeMap}
          emissive="#FFF7EA"
          emissiveIntensity={0.58}
          roughness={0.62}
          metalness={0.04}
        />
      </mesh>
    </group>
  );
}

export function LanternPhotoRibbon({
  moments,
  progressRef,
  visible = true,
  onSelectMoment,
  onFocusIndexChange,
}: LanternPhotoRibbonProps) {
  const ribbonGroupRef = useRef<THREE.Group | null>(null);
  const onFocusRef = useRef(onFocusIndexChange);
  onFocusRef.current = onFocusIndexChange;

  const placeholderTexture = useMemo(() => createSilkPlaceholderTexture(), []);
  const haloTexture = useMemo(() => createWarmHaloTexture(), []);

  const sharedGeoms = useMemo<SharedFrameGeometries>(
    () => ({
      frameGeom: new THREE.BoxGeometry(3.92, 3.92, 0.056),
      backingGeom: new THREE.BoxGeometry(3.86, 3.86, 0.042),
      matteGeom: new THREE.PlaneGeometry(3.84, 3.84),
      photoGeom: new THREE.PlaneGeometry(3.74, 3.74),
      haloGeom: new THREE.PlaneGeometry(5.2, 5.2),
    }),
    []
  );

  useEffect(() => {
    return () => {
      placeholderTexture?.dispose();
      haloTexture?.dispose();
      sharedGeoms.frameGeom.dispose();
      sharedGeoms.backingGeom.dispose();
      sharedGeoms.matteGeom.dispose();
      sharedGeoms.photoGeom.dispose();
      sharedGeoms.haloGeom.dispose();
    };
  }, [placeholderTexture, haloTexture, sharedGeoms]);

  // Virtualized active window of 14 nearest frames (60fps even with 500 Locket photos)
  const [windowStart, setWindowStart] = useState(0);
  const lastFocusIdxRef = useRef(-1);
  const lastWindowStartRef = useRef(0);

  useEffect(() => {
    lastFocusIdxRef.current = -1;
    lastWindowStartRef.current = 0;
    setWindowStart(0);
  }, [moments.length]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    if (ribbonGroupRef.current) {
      const targetScale = visible ? 1 : 0.0001;
      const nextScale = THREE.MathUtils.lerp(
        ribbonGroupRef.current.scale.x,
        targetScale,
        1 - Math.exp(-6 * dt)
      );
      ribbonGroupRef.current.scale.setScalar(nextScale);
      ribbonGroupRef.current.visible = nextScale > 0.01;
    }

    const count = moments.length;
    if (count === 0) return;

    const endZ = getRibbonEndZ(count);
    const startCamZ = PHOTO_START_Z + 11.5;
    const endCamZ = endZ + 22;
    const p = Math.max(0, Math.min(1, progressRef.current));
    const camZ = startCamZ + (endCamZ - startCamZ) * p;

    // Exact photo centered 11.5m in front of the viewer
    const focusZ = camZ - 11.5;
    const rawIdx = Math.round((PHOTO_START_Z - focusZ) / PHOTO_STEP_Z);
    const nearestIdx = Math.max(0, Math.min(count - 1, rawIdx));

    if (nearestIdx !== lastFocusIdxRef.current) {
      lastFocusIdxRef.current = nearestIdx;
      onFocusRef.current?.(nearestIdx);
    }

    if (count > ACTIVE_WINDOW_SIZE) {
      const half = Math.floor(ACTIVE_WINDOW_SIZE / 2);
      const nextStart = Math.max(
        0,
        Math.min(count - ACTIVE_WINDOW_SIZE, nearestIdx - half)
      );
      if (
        Math.abs(nextStart - lastWindowStartRef.current) >= 2 ||
        nextStart === 0 ||
        nextStart === count - ACTIVE_WINDOW_SIZE
      ) {
        if (nextStart !== lastWindowStartRef.current) {
          lastWindowStartRef.current = nextStart;
          setWindowStart(nextStart);
        }
      }
    }
  });

  const visibleSlice = useMemo(() => {
    if (moments.length <= ACTIVE_WINDOW_SIZE) {
      return moments.map((moment, idx) => ({ moment, index: idx }));
    }
    const items: { moment: Moment; index: number }[] = [];
    const end = Math.min(moments.length, windowStart + ACTIVE_WINDOW_SIZE);
    for (let i = windowStart; i < end; i++) {
      items.push({ moment: moments[i], index: i });
    }
    return items;
  }, [moments, windowStart]);

  return (
    <group ref={ribbonGroupRef} visible={visible}>
      {visibleSlice.map(({ moment, index }) => (
        <GalleryPhotoFrame
          key={moment.id}
          moment={moment}
          index={index}
          geoms={sharedGeoms}
          placeholderTexture={placeholderTexture}
          haloTexture={haloTexture}
          onSelectMoment={onSelectMoment}
        />
      ))}
    </group>
  );
}
