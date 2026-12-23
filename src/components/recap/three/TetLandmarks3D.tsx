"use client";

import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import type { CollectibleId } from "@/data/cultural-collectibles";
import { ROAD_COLLECTIBLES } from "@/data/cultural-collectibles";
import {
  SEASON_STOPS,
  getCollectiblePosition,
  getRoadFrameAt,
} from "@/components/recap/three/roadCurve";

export interface TetLandmarks3DProps {
  curve: THREE.CatmullRomCurve3;
  era: "2026" | "2027";
  collectedIds: CollectibleId[];
  onCollectItem: (id: CollectibleId) => void;
}

const MODEL_PATHS = {
  arcadeBay: "/models/arcade-bay.glb",
  shophouseCluster: "/models/shophouse-cluster.glb",
  imperialCitadel: "/models/imperial-citadel.glb",
  pleatedFanStage: "/models/pleated-fan-stage.glb",
  dragonLayered: "/models/dragon-layered.glb",
  chimLacLayered: "/models/chim-lac-layered.glb",
  doanMon: "/models/doan-mon.glb",
  ngoMon: "/models/ngo-mon.glb",
  hoianHouse: "/models/hoian-house.glb",
  trongDong: "/models/trong-dong.glb",
  trongDongStadium: "/models/trong-dong-stadium.glb",
  chuaMotCot: "/models/chua-mot-cot.glb",
  thapRua: "/models/thap-rua.glb",
  cauRong: "/models/cau-rong.glb",
  choBenThanh: "/models/cho-ben-thanh.glb",
  denHung: "/models/den-hung.glb",
  peachTree: "/models/peach-tree.glb",
  seaWave: "/models/sea-wave.glb",
  mountainPeak: "/models/mountain-peak.glb",
  lotusPillar: "/models/lotus-pillar.glb",
} as const;

// Preload all Blender 5.3 architectural setpieces, landmarks & mythic assets
Object.values(MODEL_PATHS).forEach((path) => {
  useGLTF.preload(path);
});

function cloneWithShadows(scene: THREE.Object3D): THREE.Object3D {
  const cloned = scene.clone(true);
  cloned.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      const mesh = child as THREE.Mesh;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    }
  });
  return cloned;
}

/* =========================================================================
   ANIMATED SHIMMERING BIỂN ĐÔNG OCEAN SHADER (LEFT SIDE — "50 XUỐNG BIỂN")
   ========================================================================= */

const SEA_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  varying vec2 vUv;
  varying float vWave;

  void main() {
    vUv = uv;
    vec3 pos = position;
    float shoreMask = smoothstep(0.0, 0.14, uv.x);
    float swell = sin(uv.y * 46.0 + uTime * 1.45) * 0.24
                + cos(uv.x * 18.0 - uTime * 1.1 + uv.y * 12.0) * 0.16;
    pos.y += swell * shoreMask;
    vWave = swell;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const SEA_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uNight;
  varying vec2 vUv;
  varying float vWave;

  void main() {
    vec3 shallowDay = vec3(0.11, 0.72, 0.68);
    vec3 deepDay    = vec3(0.05, 0.34, 0.54);
    vec3 shallowNit = vec3(0.08, 0.28, 0.44);
    vec3 deepNit    = vec3(0.04, 0.09, 0.26);

    vec3 shallow = mix(shallowDay, shallowNit, uNight);
    vec3 deep    = mix(deepDay, deepNit, uNight);

    float depthMix = smoothstep(0.02, 0.55, vUv.x);
    vec3 col = mix(shallow, deep, depthMix);

    float rippleA = sin(vUv.y * 120.0 + uTime * 2.1 + sin(vUv.x * 26.0) * 1.8);
    float rippleB = cos(vUv.x * 48.0 - uTime * 1.6 + vUv.y * 38.0);
    float shimmer = smoothstep(0.64, 0.98, (rippleA * 0.5 + rippleB * 0.5) * 0.5 + 0.5);
    vec3 glintCol = mix(vec3(1.0, 0.94, 0.78), vec3(1.0, 0.84, 0.45), uNight);
    col += glintCol * shimmer * (0.30 + 0.14 * uNight);

    float shoreFoam = (1.0 - smoothstep(0.0, 0.045, vUv.x)) * (0.65 + 0.35 * sin(vUv.y * 90.0 + uTime * 2.4));
    float crestFoam = smoothstep(0.22, 0.38, vWave) * 0.22;
    col = mix(col, vec3(0.94, 0.99, 0.98), clamp(shoreFoam * 0.65 + crestFoam, 0.0, 0.75));

    gl_FragColor = vec4(col, 0.96);
  }
`;

/* =========================================================================
   GLOSSY LACQUERED ROAD TEXTURE & SPLIT MYTHIC TERRAIN GEOMETRIES
   ========================================================================= */

function createRoadTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  // Sleek wet-stone / polished dark-slate reflective boulevard base
  ctx.fillStyle = "#2E2A35";
  ctx.fillRect(0, 0, 256, 512);

  // Subtle brushed stone grain
  ctx.fillStyle = "rgba(255, 245, 224, 0.05)";
  for (let i = 0; i < 420; i++) {
    const x = (i * 73) % 256;
    const y = (i * 139) % 512;
    ctx.fillRect(x, y, 2, 3);
  }

  // Crisp ivory-gold shoulder borders
  ctx.fillStyle = "#FFF4DA";
  ctx.fillRect(8, 0, 9, 512);
  ctx.fillRect(239, 0, 9, 512);

  // Luminous golden center dashes
  ctx.fillStyle = "#FFC845";
  for (let y = 16; y < 512; y += 96) {
    ctx.fillRect(121, y, 14, 56);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 28);
  tex.anisotropy = 4;
  return tex;
}

function buildSplitMythicGeometries(curve: THREE.CatmullRomCurve3) {
  const segments = 140;
  const halfRoad = 2.75;
  const curbWidth = 0.42;
  const curbHeight = 0.18;

  const roadPos: number[] = [];
  const roadNorm: number[] = [];
  const roadUvs: number[] = [];
  const roadIndices: number[] = [];

  const curbPos: number[] = [];
  const curbNorm: number[] = [];
  const curbIndices: number[] = [];

  // LEFT SIDE ("50 Xuống Biển"): Shimmering Biển Đông Ocean Ribbon (-3.1m -> -96m)
  const seaCols = 10;
  const seaPos: number[] = [];
  const seaUvs: number[] = [];
  const seaIndices: number[] = [];

  // RIGHT SIDE ("50 Lên Non"): Layered Anime Emerald-Jade Mountain Foothills (+3.1m -> +96m)
  const hillCols = 10;
  const hillPos: number[] = [];
  const hillColors: number[] = [];
  const hillIndices: number[] = [];

  const springJade = new THREE.Color("#2C9874");
  const summerEmerald = new THREE.Color("#218868");
  const autumnGold = new THREE.Color("#B48C48");
  const winterMist = new THREE.Color("#3D496C");
  const tempCol = new THREE.Color();

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const { point, right } = getRoadFrameAt(curve, t);

    const lx = point.x - right.x * halfRoad;
    const lz = point.z - right.z * halfRoad;
    const rx = point.x + right.x * halfRoad;
    const rz = point.z + right.z * halfRoad;
    const ry = point.y + 0.01;

    roadPos.push(lx, ry, lz, rx, ry, rz);
    roadNorm.push(0, 1, 0, 0, 1, 0);
    roadUvs.push(0, t, 1, t);

    if (i < segments) {
      const a = i * 2;
      roadIndices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }

    const lOut = halfRoad + curbWidth;
    const baseCurbIdx = i * 4;
    curbPos.push(
      point.x - right.x * lOut,
      point.y + curbHeight,
      point.z - right.z * lOut,
      lx,
      point.y + curbHeight,
      lz,
      rx,
      point.y + curbHeight,
      rz,
      point.x + right.x * lOut,
      point.y + curbHeight,
      point.z + right.z * lOut
    );
    curbNorm.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);

    if (i < segments) {
      const next = baseCurbIdx + 4;
      curbIndices.push(
        baseCurbIdx,
        baseCurbIdx + 1,
        next,
        baseCurbIdx + 1,
        next + 1,
        next,
        baseCurbIdx + 2,
        baseCurbIdx + 3,
        next + 2,
        baseCurbIdx + 3,
        next + 3,
        next + 2
      );
    }

    // Left Biển Đông Ocean Surface (vast panoramic sea horizon)
    for (let c = 0; c <= seaCols; c++) {
      const u = c / seaCols;
      const dist = halfRoad + curbWidth - 0.1 + u * 116;
      const px = point.x - right.x * dist;
      const pz = point.z - right.z * dist;
      const py = point.y - 0.38;
      seaPos.push(px, py, pz);
      seaUvs.push(u, t);
    }

    if (i < segments) {
      const stride = seaCols + 1;
      const rowA = i * stride;
      const rowB = (i + 1) * stride;
      for (let c = 0; c < seaCols; c++) {
        seaIndices.push(
          rowA + c,
          rowB + c,
          rowA + c + 1,
          rowA + c + 1,
          rowB + c,
          rowB + c + 1
        );
      }
    }

    // Right Mountain Foothills Surface
    if (t < 0.35) {
      tempCol.lerpColors(springJade, summerEmerald, t / 0.35);
    } else if (t < 0.68) {
      tempCol.lerpColors(summerEmerald, autumnGold, (t - 0.35) / 0.33);
    } else {
      tempCol.lerpColors(autumnGold, winterMist, (t - 0.68) / 0.32);
    }

    for (let c = 0; c <= hillCols; c++) {
      const u = c / hillCols;
      const dist = halfRoad + curbWidth - 0.1 + u * 116;
      const px = point.x + right.x * dist;
      const pz = point.z + right.z * dist;

      // Wide airy flat valley for uncluttered landmarks & distant skyline, rising gently past 26m
      const rise = THREE.MathUtils.smoothstep(dist, 26, 72);
      const undulation =
        Math.sin(t * 16 + dist * 0.09) * 2.4 +
        Math.cos(t * 9 - dist * 0.07) * 1.8;
      const py = point.y - 0.16 + rise * (7.2 + undulation);

      hillPos.push(px, py, pz);
      const shade = 0.84 + rise * 0.22;
      hillColors.push(tempCol.r * shade, tempCol.g * shade, tempCol.b * shade);
    }

    if (i < segments) {
      const stride = hillCols + 1;
      const rowA = i * stride;
      const rowB = (i + 1) * stride;
      for (let c = 0; c < hillCols; c++) {
        hillIndices.push(
          rowA + c,
          rowA + c + 1,
          rowB + c,
          rowA + c + 1,
          rowB + c + 1,
          rowB + c
        );
      }
    }
  }

  const roadGeometry = new THREE.BufferGeometry();
  roadGeometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(roadPos, 3)
  );
  roadGeometry.setAttribute(
    "normal",
    new THREE.Float32BufferAttribute(roadNorm, 3)
  );
  roadGeometry.setAttribute("uv", new THREE.Float32BufferAttribute(roadUvs, 2));
  roadGeometry.setIndex(roadIndices);

  const curbGeometry = new THREE.BufferGeometry();
  curbGeometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(curbPos, 3)
  );
  curbGeometry.setAttribute(
    "normal",
    new THREE.Float32BufferAttribute(curbNorm, 3)
  );
  curbGeometry.setIndex(curbIndices);

  const seaGeometry = new THREE.BufferGeometry();
  seaGeometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(seaPos, 3)
  );
  seaGeometry.setAttribute("uv", new THREE.Float32BufferAttribute(seaUvs, 2));
  seaGeometry.setIndex(seaIndices);
  seaGeometry.computeVertexNormals();

  const hillGeometry = new THREE.BufferGeometry();
  hillGeometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(hillPos, 3)
  );
  hillGeometry.setAttribute(
    "color",
    new THREE.Float32BufferAttribute(hillColors, 3)
  );
  hillGeometry.setIndex(hillIndices);
  hillGeometry.computeVertexNormals();

  return { roadGeometry, curbGeometry, seaGeometry, hillGeometry };
}

/* =========================================================================
   BLENDER .GLB WRAPPERS & LAYERED MYTHIC CREATURES
   ========================================================================= */

function ClonedGltfAsset({
  url,
  position,
  rotationY = 0,
  scale = 1,
}: {
  url: string;
  position: [number, number, number];
  rotationY?: number;
  scale?: number | [number, number, number];
}) {
  const { scene } = useGLTF(url);
  const cloned = useMemo(() => cloneWithShadows(scene), [scene]);

  return (
    <primitive
      object={cloned}
      position={position}
      rotation={[0, rotationY, 0]}
      scale={scale}
    />
  );
}

/** Layered-Scale Rồng Lạc Việt gently undulating in the left sky */
function SoaringDragonGLB({
  position,
  rotationY,
  scale = 1,
  phase = 0,
}: {
  position: [number, number, number];
  rotationY: number;
  scale?: number;
  phase?: number;
}) {
  const { scene } = useGLTF(MODEL_PATHS.dragonLayered);
  const cloned = useMemo(() => cloneWithShadows(scene), [scene]);
  const groupRef = useRef<THREE.Group | null>(null);

  useFrame((state) => {
    const g = groupRef.current;
    if (!g) return;
    const t = state.clock.getElapsedTime();
    g.position.y = position[1] + Math.sin(t * 1.15 + phase) * 0.72;
    g.rotation.x = Math.cos(t * 1.15 + phase) * 0.08;
    g.rotation.z = Math.sin(t * 0.85 + phase) * 0.09;
  });

  return (
    <group
      ref={groupRef}
      position={position}
      rotation={[0, rotationY, 0]}
      scale={scale}
    >
      <primitive object={cloned} />
    </group>
  );
}

/** Layered-Plumage Chim Lạc / Tiên Hạc gliding & banking in the right sky */
function SoaringChimLacGLB({
  position,
  rotationY,
  scale = 1,
  phase = 0,
}: {
  position: [number, number, number];
  rotationY: number;
  scale?: number;
  phase?: number;
}) {
  const { scene } = useGLTF(MODEL_PATHS.chimLacLayered);
  const cloned = useMemo(() => cloneWithShadows(scene), [scene]);
  const groupRef = useRef<THREE.Group | null>(null);

  useFrame((state) => {
    const g = groupRef.current;
    if (!g) return;
    const t = state.clock.getElapsedTime();
    g.position.y = position[1] + Math.sin(t * 1.3 + phase) * 0.65;
    g.rotation.z = Math.sin(t * 0.95 + phase) * 0.14;
    g.rotation.x = Math.cos(t * 1.3 + phase) * 0.06;
  });

  return (
    <group
      ref={groupRef}
      position={position}
      rotation={[0, rotationY, 0]}
      scale={scale}
    >
      <primitive object={cloned} />
    </group>
  );
}

/**
 * MONUMENTAL FINALE STAGE (t = 0.98):
 * - Rotating Trống Đồng Đông Sơn bronze drum platform
 * - Giant 36m 24-Fold Zigzag Pleated Golden Paper Fan Backdrop facing the camera (+Z)
 * - 2 Circular Golden Exhibition Pedestals displaying miniature Đoan Môn & Imperial Citadel dioramas
 * - Flanking Soaring Layered Rồng Lạc Việt (left) & Chim Lạc Tiên (right)
 * - Background karst horizon peaks sealing the sky behind the fan
 */
function MonumentalFinaleStage({
  position,
  stadiumRotY,
  era,
}: {
  position: [number, number, number];
  stadiumRotY: number;
  era: "2026" | "2027";
}) {
  const { scene: drumScene } = useGLTF(MODEL_PATHS.trongDong);
  const { scene: stadiumScene } = useGLTF(MODEL_PATHS.trongDongStadium);
  const { scene: fanScene } = useGLTF(MODEL_PATHS.pleatedFanStage);
  const { scene: doanMonScene } = useGLTF(MODEL_PATHS.doanMon);
  const { scene: citadelScene } = useGLTF(MODEL_PATHS.imperialCitadel);
  const { scene: peakScene } = useGLTF(MODEL_PATHS.mountainPeak);

  const clonedDrum = useMemo(() => cloneWithShadows(drumScene), [drumScene]);
  const clonedStadium = useMemo(
    () => cloneWithShadows(stadiumScene),
    [stadiumScene]
  );
  const clonedFan = useMemo(() => cloneWithShadows(fanScene), [fanScene]);
  const miniDoanMon = useMemo(() => cloneWithShadows(doanMonScene), [doanMonScene]);
  const miniCitadel = useMemo(() => cloneWithShadows(citadelScene), [citadelScene]);
  const backPeakL = useMemo(() => cloneWithShadows(peakScene), [peakScene]);
  const backPeakC = useMemo(() => cloneWithShadows(peakScene), [peakScene]);
  const backPeakR = useMemo(() => cloneWithShadows(peakScene), [peakScene]);

  const discRef = useRef<THREE.Group | null>(null);

  useFrame((_, delta) => {
    if (discRef.current) {
      discRef.current.rotation.y += Math.min(delta, 0.05) * 0.14;
    }
  });

  const isNight = era === "2027";

  return (
    <group position={position}>
      {/* Wide Terraced Stone Sanctuary Foundation beneath Sân Vận Động Trống Đồng */}
      <mesh position={[0, -0.64, 0]} receiveShadow>
        <cylinderGeometry args={[18.2, 20.0, 0.72, 48]} />
        <meshStandardMaterial
          color={isNight ? "#241B46" : "#E8DCC5"}
          roughness={0.75}
        />
      </mesh>

      {/* Luminous Brushed-Gold Arena Inner Ring */}
      <mesh position={[0, -0.26, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[10.4, 11.1, 48]} />
        <meshStandardMaterial
          color="#FFB703"
          emissive="#FFB703"
          emissiveIntensity={isNight ? 0.85 : 0.3}
          metalness={0.8}
          roughness={0.24}
        />
      </mesh>

      {/* SÂN VẬN ĐỘNG TRỐNG ĐỒNG (34m Bronze-Drum Stadium with open +Z entrance portal aligned to approaching road) */}
      <primitive
        object={clonedStadium}
        position={[0, -0.58, 0]}
        rotation={[0, stadiumRotY, 0]}
        scale={1.0}
      />

      {/* Slowly Rotating Blender Sculpted Trống Đồng Đông Sơn Disc at Center Field */}
      <group ref={discRef} position={[0, -0.8, 0]}>
        <primitive object={clonedDrum} scale={[1.14, 0.96, 1.14]} />
      </group>

      {/* MONUMENTAL 36m 24-FOLD ZIGZAG PLEATED GOLDEN PAPER FAN rising behind the far stadium rim */}
      <primitive
        object={clonedFan}
        position={[0, 1.8, -22.5]}
        rotation={[0, 0, 0]}
        scale={1.12}
      />

      {/* Dedicated Warm Architectural Lighting sculpting the Stadium Bowl & 24-fold Golden Fan */}
      <pointLight
        position={[0, 10.5, -14.0]}
        color="#FFD166"
        intensity={isNight ? 150 : 85}
        distance={48}
        decay={1.8}
      />
      <pointLight
        position={[-11, 7.5, -13.5]}
        color="#FFAE42"
        intensity={isNight ? 75 : 42}
        distance={30}
        decay={2}
      />
      <pointLight
        position={[11, 7.5, -13.5]}
        color="#FFAE42"
        intensity={isNight ? 75 : 42}
        distance={30}
        decay={2}
      />

      {/* 2 Circular Golden Exhibition Pedestals cleanly inside the 11.6m Stadium Arena */}
      {(
        [
          { x: -8.6, z: -5.6, model: miniDoanMon, scale: 0.22, rotY: 0.48 },
          { x: 8.6, z: -5.6, model: miniCitadel, scale: 0.19, rotY: -0.48 },
        ] as const
      ).map((ped, idx) => (
        <group key={idx} position={[ped.x, -0.22, ped.z]}>
          <mesh position={[0, 0.35, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[1.95, 2.3, 0.7, 32]} />
            <meshStandardMaterial
              color="#D4A036"
              metalness={0.76}
              roughness={0.26}
            />
          </mesh>
          <mesh position={[0, 0.73, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[1.75, 2.0, 32]} />
            <meshStandardMaterial
              color="#FFD166"
              emissive="#FFB703"
              emissiveIntensity={isNight ? 0.9 : 0.35}
            />
          </mesh>
          <primitive
            object={ped.model}
            position={[0, 0.72, 0]}
            rotation={[0, ped.rotY, 0]}
            scale={ped.scale}
          />
        </group>
      ))}

      {/* Mythic Grand Finale Pair circling ABOVE the Stadium Oculus Roof (H=11.57m) */}
      <SoaringDragonGLB
        position={[-13.5, 13.8, -4.5]}
        rotationY={0.55}
        scale={1.18}
        phase={0.4}
      />
      <SoaringChimLacGLB
        position={[13.5, 14.2, -4.5]}
        rotationY={-0.55}
        scale={1.18}
        phase={2.1}
      />

      {/* Sealed Distant Mountain Horizon behind the Stadium & Golden Fan */}
      <primitive
        object={backPeakL}
        position={[-30, -1.5, -46]}
        rotation={[0, 0.4, 0]}
        scale={1.8}
      />
      <primitive
        object={backPeakC}
        position={[0, -1.8, -56]}
        rotation={[0, -0.2, 0]}
        scale={2.0}
      />
      <primitive
        object={backPeakR}
        position={[30, -1.5, -46]}
        rotation={[0, -0.5, 0]}
        scale={1.8}
      />

      <pointLight
        position={[0, 6.2, 0]}
        color={isNight ? "#FFD166" : "#FFF3D6"}
        intensity={isNight ? 95 : 42}
        distance={36}
        decay={2}
      />
    </group>
  );
}

/** Overhead Swaying Glowing 3D Silk Lantern Arch */
function HoiAnLanternArch({
  position,
  rotationY,
  isNight,
}: {
  position: [number, number, number];
  rotationY: number;
  isNight: boolean;
}) {
  const lanternsGroupRef = useRef<THREE.Group | null>(null);

  useFrame((state) => {
    if (!lanternsGroupRef.current) return;
    const t = state.clock.getElapsedTime();
    lanternsGroupRef.current.rotation.x =
      Math.sin(t * 1.35 + position[2] * 0.2) * 0.055;
  });

  const lanternColors = ["#E63946", "#FFB703", "#1B998B", "#FF6B2B", "#FFB703"];

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {[-3.8, 3.8].map((px) => (
        <mesh key={px} position={[px, 2.9, 0]} castShadow>
          <cylinderGeometry args={[0.075, 0.095, 5.8, 10]} />
          <meshStandardMaterial color="#5B3720" roughness={0.82} />
        </mesh>
      ))}
      <mesh position={[0, 5.55, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.02, 0.02, 7.7, 6]} />
        <meshStandardMaterial color="#231F20" />
      </mesh>
      <group ref={lanternsGroupRef} position={[0, 5.55, 0]}>
        {lanternColors.map((col, idx) => {
          const x = -2.4 + idx * 1.2;
          const sagY = -0.35 - Math.cos((idx - 2) * 0.65) * 0.35;
          return (
            <group key={idx} position={[x, sagY, 0]}>
              <mesh scale={[1, 1.24, 1]}>
                <sphereGeometry args={[0.29, 16, 14]} />
                <meshStandardMaterial
                  color={col}
                  emissive={col}
                  emissiveIntensity={isNight ? 2.0 : 1.05}
                  roughness={0.32}
                />
              </mesh>
              <mesh position={[0, -0.45, 0]}>
                <cylinderGeometry args={[0.028, 0.014, 0.28, 8]} />
                <meshStandardMaterial
                  color="#FFD166"
                  emissive="#FFB703"
                  emissiveIntensity={0.45}
                />
              </mesh>
            </group>
          );
        })}
      </group>
      <pointLight
        position={[0, 4.5, 0]}
        color="#FFB703"
        intensity={isNight ? 42 : 18}
        distance={18}
        decay={2}
      />
    </group>
  );
}

/* =========================================================================
   4 INTERACTIVE 3D COLLECTIBLE RELICS ON GOLDEN PEDESTALS
   ========================================================================= */

function CollectibleRelic3D({
  id,
  position,
  collected,
  onCollect,
}: {
  id: CollectibleId;
  position: [number, number, number];
  collected: boolean;
  onCollect: (id: CollectibleId) => void;
}) {
  const floatRef = useRef<THREE.Group | null>(null);
  const ringRef = useRef<THREE.Mesh | null>(null);
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    return () => {
      if (typeof document !== "undefined") {
        document.body.style.cursor = "auto";
      }
    };
  }, []);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.getElapsedTime();
    if (floatRef.current) {
      floatRef.current.position.y =
        (collected ? 0.58 : 0.96) + Math.sin(t * 2.1 + position[2]) * 0.13;
      floatRef.current.rotation.y += dt * (hovered ? 1.8 : 0.72);
      const targetScale = collected ? 0.52 : hovered ? 1.18 : 1;
      const nextScale = THREE.MathUtils.lerp(
        floatRef.current.scale.x,
        targetScale,
        1 - Math.exp(-9 * dt)
      );
      floatRef.current.scale.setScalar(nextScale);
    }
    if (ringRef.current) {
      ringRef.current.rotation.z += dt * 0.85;
    }
  });

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (!collected) {
      onCollect(id);
    }
  };

  return (
    <group position={position}>
      <mesh position={[0, -0.78, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.56, 0.72, 0.36, 24]} />
        <meshStandardMaterial
          color={collected ? "#1B998B" : "#E8B038"}
          metalness={0.72}
          roughness={0.26}
        />
      </mesh>
      <mesh
        ref={ringRef}
        position={[0, -0.56, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
      >
        <ringGeometry args={[0.64, 0.82, 32]} />
        <meshBasicMaterial
          color={collected ? "#2EC4B6" : "#FFD166"}
          side={THREE.DoubleSide}
          transparent
          opacity={collected ? 0.48 : hovered ? 0.95 : 0.72}
        />
      </mesh>

      {collected && (
        <mesh position={[0, 0.9, 0]}>
          <cylinderGeometry args={[0.12, 0.34, 2.7, 16, 1, true]} />
          <meshBasicMaterial
            color="#2EC4B6"
            transparent
            opacity={0.22}
            side={THREE.DoubleSide}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
      )}

      <group
        ref={floatRef}
        position={[0, 0.96, 0]}
        onClick={handleClick}
        onPointerOver={(e) => {
          e.stopPropagation();
          if (!collected) {
            setHovered(true);
            document.body.style.cursor = "pointer";
          }
        }}
        onPointerOut={() => {
          setHovered(false);
          document.body.style.cursor = "auto";
        }}
      >
        {id === "banh-chung-tra-sen" && (
          <group>
            <mesh castShadow>
              <boxGeometry args={[0.82, 0.3, 0.82]} />
              <meshStandardMaterial
                color="#1B998B"
                emissive="#1B998B"
                emissiveIntensity={hovered ? 0.45 : 0.16}
                roughness={0.45}
              />
            </mesh>
            <mesh>
              <boxGeometry args={[0.86, 0.32, 0.09]} />
              <meshStandardMaterial color="#F5DEB3" roughness={0.55} />
            </mesh>
            <mesh>
              <boxGeometry args={[0.09, 0.32, 0.86]} />
              <meshStandardMaterial color="#F5DEB3" roughness={0.55} />
            </mesh>
            <mesh position={[0.4, 0.3, 0.18]} castShadow>
              <cylinderGeometry args={[0.19, 0.12, 0.26, 18]} />
              <meshStandardMaterial color="#FFFBF0" roughness={0.22} />
            </mesh>
          </group>
        )}

        {id === "ca-phe-non-la" && (
          <group>
            <mesh position={[-0.22, -0.05, 0]} castShadow>
              <cylinderGeometry args={[0.2, 0.16, 0.54, 18]} />
              <meshStandardMaterial color="#5C3A21" roughness={0.22} />
            </mesh>
            <mesh position={[-0.22, 0.34, 0]} castShadow>
              <cylinderGeometry args={[0.23, 0.2, 0.26, 18]} />
              <meshStandardMaterial
                color="#E5E7EB"
                metalness={0.86}
                roughness={0.18}
              />
            </mesh>
            <mesh
              position={[0.3, 0.22, 0.08]}
              rotation={[0.24, 0, -0.44]}
              castShadow
            >
              <coneGeometry args={[0.52, 0.3, 28]} />
              <meshStandardMaterial color="#F5DC93" roughness={0.62} />
            </mesh>
          </group>
        )}

        {id === "den-long-banh-com" && (
          <group>
            <mesh scale={[1, 1.24, 1]} castShadow>
              <sphereGeometry args={[0.44, 22, 18]} />
              <meshStandardMaterial
                color="#E63946"
                emissive="#FF6B2B"
                emissiveIntensity={hovered ? 1.5 : 0.9}
                roughness={0.32}
              />
            </mesh>
            <mesh position={[0, 0.52, 0]}>
              <cylinderGeometry args={[0.16, 0.16, 0.09, 16]} />
              <meshStandardMaterial
                color="#FFD166"
                metalness={0.78}
                roughness={0.22}
              />
            </mesh>
            <mesh position={[0, -0.52, 0]}>
              <cylinderGeometry args={[0.16, 0.16, 0.09, 16]} />
              <meshStandardMaterial
                color="#FFD166"
                metalness={0.78}
                roughness={0.22}
              />
            </mesh>
            <mesh position={[0.44, -0.2, 0.26]} castShadow>
              <boxGeometry args={[0.38, 0.16, 0.38]} />
              <meshStandardMaterial color="#2EC4B6" roughness={0.4} />
            </mesh>
          </group>
        )}

        {id === "gom-bat-trang-pho" && (
          <group>
            <mesh position={[0, -0.02, 0]} castShadow>
              <sphereGeometry args={[0.38, 24, 20]} />
              <meshStandardMaterial color="#FFFDF7" roughness={0.18} />
            </mesh>
            <mesh position={[0, 0.02, 0]}>
              <torusGeometry args={[0.36, 0.046, 12, 28]} />
              <meshStandardMaterial color="#1D4E89" roughness={0.18} />
            </mesh>
            <mesh position={[0, 0.42, 0]} castShadow>
              <cylinderGeometry args={[0.17, 0.12, 0.4, 20]} />
              <meshStandardMaterial color="#FFFDF7" roughness={0.18} />
            </mesh>
            <mesh position={[0, 0.62, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.17, 0.032, 10, 22]} />
              <meshStandardMaterial color="#1D4E89" roughness={0.18} />
            </mesh>
          </group>
        )}
      </group>
    </group>
  );
}

/* =========================================================================
   3-LAYER ARCHITECTURAL + MYTHIC GLB WORLD (mounted inside local Suspense)
   ========================================================================= */

interface PlacementItem {
  pos: [number, number, number];
  rotY: number;
  scale: number | [number, number, number];
}

interface FlyingPlacementItem {
  pos: [number, number, number];
  rotY: number;
  scale: number;
  phase: number;
}

interface ThreeLayerPlacements {
  arcadeBays: PlacementItem[];
  shophouseClusters: PlacementItem[];
  doanMon: { pos: [number, number, number]; rotY: number };
  ngoMon: { pos: [number, number, number]; rotY: number };
  imperialCitadel: { pos: [number, number, number]; rotY: number };
  thapRua: { pos: [number, number, number]; rotY: number };
  chuaMotCot: { pos: [number, number, number]; rotY: number };
  cauRong: { pos: [number, number, number]; rotY: number };
  choBenThanh: { pos: [number, number, number]; rotY: number };
  denHung: { pos: [number, number, number]; rotY: number };
  hoianAccentHouses: PlacementItem[];
  peachTrees: PlacementItem[];
  seaWaves: PlacementItem[];
  mountainPeaks: PlacementItem[];
  seaIslands: PlacementItem[];
  lotusPillars: PlacementItem[];
  dragons: FlyingPlacementItem[];
  chimLacs: FlyingPlacementItem[];
  plazaPos: [number, number, number];
  stadiumRotY: number;
}

function ThreeLayerSetpieces({
  placements,
  era,
}: {
  placements: ThreeLayerPlacements;
  era: "2026" | "2027";
}) {
  return (
    <group>
      {/* LAYER 1 — FOREGROUND: Arched Terracotta Colonnade Arcade Bays framing the drive */}
      {placements.arcadeBays.map((bay, idx) => (
        <ClonedGltfAsset
          key={`arcade-${idx}`}
          url={MODEL_PATHS.arcadeBay}
          position={bay.pos}
          rotationY={bay.rotY}
          scale={bay.scale}
        />
      ))}

      {/* CONTINUOUS ROYAL CURB FRAMING: Glowing Lotus Lantern Pillars */}
      {placements.lotusPillars.map((pillar, idx) => (
        <ClonedGltfAsset
          key={`lotus-${idx}`}
          url={MODEL_PATHS.lotusPillar}
          position={pillar.pos}
          rotationY={pillar.rotY}
          scale={pillar.scale}
        />
      ))}

      {/* LAYER 2 — MIDGROUND: Dense Continuous 70+ Heritage Shophouse Skyline Blocks */}
      {placements.shophouseClusters.map((cluster, idx) => (
        <ClonedGltfAsset
          key={`cluster-${idx}`}
          url={MODEL_PATHS.shophouseCluster}
          position={cluster.pos}
          rotationY={cluster.rotY}
          scale={cluster.scale}
        />
      ))}

      {/* LAYER 2 — ICONIC 3-REGION VIETNAMESE LANDMARKS (Bắc - Trung - Nam - Đất Tổ) */}
      {/* Hồi I (Bắc Bộ): Tháp Rùa Hồ Gươm, Đoan Môn Hoàng Thành Thăng Long & Chùa Một Cột */}
      <ClonedGltfAsset
        url={MODEL_PATHS.thapRua}
        position={placements.thapRua.pos}
        rotationY={placements.thapRua.rotY}
        scale={1.04}
      />
      <ClonedGltfAsset
        url={MODEL_PATHS.doanMon}
        position={placements.doanMon.pos}
        rotationY={placements.doanMon.rotY}
        scale={1.06}
      />
      <ClonedGltfAsset
        url={MODEL_PATHS.chuaMotCot}
        position={placements.chuaMotCot.pos}
        rotationY={placements.chuaMotCot.rotY}
        scale={1.05}
      />

      {/* Hồi II (Miền Trung & Biển Đông): Cầu Rồng Đà Nẵng & Ngọ Môn Kinh Thành Huế */}
      <ClonedGltfAsset
        url={MODEL_PATHS.cauRong}
        position={placements.cauRong.pos}
        rotationY={placements.cauRong.rotY}
        scale={1.04}
      />
      <ClonedGltfAsset
        url={MODEL_PATHS.ngoMon}
        position={placements.ngoMon.pos}
        rotationY={placements.ngoMon.rotY}
        scale={1.05}
      />

      {/* Hồi III (Ba Miền & Non Cao): Chợ Bến Thành Sài Gòn, Phố Cổ Hội An & Fluted Imperial Citadel */}
      <ClonedGltfAsset
        url={MODEL_PATHS.choBenThanh}
        position={placements.choBenThanh.pos}
        rotationY={placements.choBenThanh.rotY}
        scale={1.0}
      />
      <ClonedGltfAsset
        url={MODEL_PATHS.imperialCitadel}
        position={placements.imperialCitadel.pos}
        rotationY={placements.imperialCitadel.rotY}
        scale={1.12}
      />
      {placements.hoianAccentHouses.map((house, idx) => (
        <ClonedGltfAsset
          key={`hoian-accent-${idx}`}
          url={MODEL_PATHS.hoianHouse}
          position={house.pos}
          rotationY={house.rotY}
          scale={house.scale}
        />
      ))}

      {/* Hồi IV (Đất Tổ Phú Thọ): Cổng Đền Hùng dẫn lối vào Sân Vận Động Trống Đồng */}
      <ClonedGltfAsset
        url={MODEL_PATHS.denHung}
        position={placements.denHung.pos}
        rotationY={placements.denHung.rotY}
        scale={1.05}
      />

      {/* LAYER 2 — MYTHIC SHORE WAVES, BLOOMING PEACH TREES & LAYERED DRAGON / CHIM LẠC */}
      {placements.seaWaves.map((wave, idx) => (
        <ClonedGltfAsset
          key={`wave-${idx}`}
          url={MODEL_PATHS.seaWave}
          position={wave.pos}
          rotationY={wave.rotY}
          scale={wave.scale}
        />
      ))}
      {placements.peachTrees.map((tree, idx) => (
        <ClonedGltfAsset
          key={`peach-${idx}`}
          url={MODEL_PATHS.peachTree}
          position={tree.pos}
          rotationY={tree.rotY}
          scale={tree.scale}
        />
      ))}
      {placements.dragons.map((dragon, idx) => (
        <SoaringDragonGLB
          key={`dragon-${idx}`}
          position={dragon.pos}
          rotationY={dragon.rotY}
          scale={dragon.scale}
          phase={dragon.phase}
        />
      ))}
      {placements.chimLacs.map((bird, idx) => (
        <SoaringChimLacGLB
          key={`chimlac-${idx}`}
          position={bird.pos}
          rotationY={bird.rotY}
          scale={bird.scale}
          phase={bird.phase}
        />
      ))}

      {/* LAYER 3 — BACKGROUND: Sealed Karst Mountain Skyline (Right) & Archipelago Islands (Left) */}
      {placements.mountainPeaks.map((peak, idx) => (
        <ClonedGltfAsset
          key={`peak-${idx}`}
          url={MODEL_PATHS.mountainPeak}
          position={peak.pos}
          rotationY={peak.rotY}
          scale={peak.scale}
        />
      ))}
      {placements.seaIslands.map((island, idx) => (
        <ClonedGltfAsset
          key={`island-${idx}`}
          url={MODEL_PATHS.mountainPeak}
          position={island.pos}
          rotationY={island.rotY}
          scale={island.scale}
        />
      ))}

      {/* MONUMENTAL FINALE STAGE: Sân Vận Động Trống Đồng + 36m Pleated Golden Fan + Exhibition Pedestals */}
      <MonumentalFinaleStage
        position={placements.plazaPos}
        stadiumRotY={placements.stadiumRotY}
        era={era}
      />
    </group>
  );
}

/* =========================================================================
   MAIN EXPORT: TetLandmarks3D
   ========================================================================= */

export function TetLandmarks3D({
  curve,
  era,
  collectedIds,
  onCollectItem,
}: TetLandmarks3DProps) {
  const isNight = era === "2027";
  const nightBlendRef = useRef(0);

  const { roadGeometry, curbGeometry, seaGeometry, hillGeometry } = useMemo(
    () => buildSplitMythicGeometries(curve),
    [curve]
  );

  const roadTexture = useMemo(() => createRoadTexture(), []);

  const seaMaterial = useMemo(() => {
    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uNight: { value: 0 },
      },
      vertexShader: SEA_VERTEX_SHADER,
      fragmentShader: SEA_FRAGMENT_SHADER,
      transparent: true,
    });
  }, []);

  useEffect(() => {
    return () => {
      roadGeometry.dispose();
      curbGeometry.dispose();
      seaGeometry.dispose();
      hillGeometry.dispose();
      roadTexture?.dispose();
      seaMaterial.dispose();
    };
  }, [
    roadGeometry,
    curbGeometry,
    seaGeometry,
    hillGeometry,
    roadTexture,
    seaMaterial,
  ]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    seaMaterial.uniforms.uTime.value = state.clock.getElapsedTime();
    nightBlendRef.current = THREE.MathUtils.lerp(
      nightBlendRef.current,
      isNight ? 1 : 0,
      1 - Math.exp(-3.0 * dt)
    );
    seaMaterial.uniforms.uNight.value = nightBlendRef.current;
  });

  const { placements, lanternArches, collectibles, citadelLightPos } =
    useMemo(() => {
      const placeSide = (
        t: number,
        side: -1 | 1,
        lateral: number,
        yOffset = -0.06
      ) => {
        const { point, tangent, right } = getRoadFrameAt(curve, t);
        const pos: [number, number, number] = [
          point.x + right.x * side * lateral,
          point.y + yOffset,
          point.z + right.z * side * lateral,
        ];
        const rotY = Math.atan2(-right.x * side, -right.z * side);
        const headingY = Math.atan2(tangent.x, tangent.z);
        return { pos, rotY, headingY };
      };

      const plazaFrame = getRoadFrameAt(curve, SEASON_STOPS.plaza.center);

      // LAYER 1 — GRAND CEREMONIAL GATE ARCHES ONLY (2 extra-wide airy gates: ~11.8m clear width, ~6.8m tall!)
      const arcadeStops = [0.05, 0.56];
      const arcadeBays: PlacementItem[] = arcadeStops.map((at) => {
        const frame = getRoadFrameAt(curve, at);
        return {
          pos: [frame.point.x, frame.point.y - 0.02, frame.point.z],
          rotY: frame.headingY,
          scale: [1.6, 1.38, 1.05],
        };
      });

      // Airy Lotus Lantern Pillars spaced wide outside curbs (lateral ±4.6m, 9 spacious pairs)
      const collectibleSlots = [
        { t: 0.2, side: 1 },
        { t: 0.39, side: -1 },
        { t: 0.6, side: 1 },
        { t: 0.78, side: -1 },
      ];
      const lotusPillars: PlacementItem[] = [];
      const pillarStops = [0.08, 0.18, 0.28, 0.38, 0.48, 0.58, 0.68, 0.78, 0.88];
      for (const pt of pillarStops) {
        for (const side of [-1, 1] as const) {
          const tooClose = collectibleSlots.some(
            (cs) => cs.side === side && Math.abs(cs.t - pt) < 0.03
          );
          if (tooClose) continue;
          const placed = placeSide(pt, side, 4.6, 0.02);
          lotusPillars.push({
            pos: placed.pos,
            rotY: placed.rotY,
            scale: 0.92,
          });
        }
      }

      // LAYER 2 — DISTANT SCENIC SHOPHOUSE SKYLINE (6 well-spaced clusters pushed back to ±24..28m so nothing crowds the road!)
      const clusterSpecs: {
        t: number;
        side: -1 | 1;
        lateral: number;
        scale: number;
      }[] = [
        // Left distant bay skyline
        { t: 0.26, side: -1, lateral: 25.5, scale: 1.05 },
        { t: 0.54, side: -1, lateral: 24.5, scale: 1.08 },
        { t: 0.76, side: -1, lateral: 26.5, scale: 1.04 },
        // Right distant hillside skyline
        { t: 0.12, side: 1, lateral: 26.0, scale: 1.06 },
        { t: 0.48, side: 1, lateral: 25.5, scale: 1.08 },
        { t: 0.74, side: 1, lateral: 27.5, scale: 1.05 },
      ];
      const shophouseClusters: PlacementItem[] = clusterSpecs.map((c) => {
        const placed = placeSide(c.t, c.side, c.lateral, -0.08);
        return {
          pos: placed.pos,
          rotY: placed.headingY,
          scale: c.scale,
        };
      });

      // GRAND UNCLUTTERED OPEN CLEARINGS FOR ALL ICONIC 3-REGION LANDMARKS (lateral ±15..20m)
      const thapRua = placeSide(0.11, -1, 15.5, -0.35);
      const doanMon = placeSide(0.18, -1, 18.8, -0.08);
      const chuaMotCot = placeSide(0.22, 1, 15.5, -0.06);
      const cauRongRaw = placeSide(0.36, -1, 17.5, -0.36);
      const cauRong = { pos: cauRongRaw.pos, rotY: cauRongRaw.headingY };
      const ngoMon = placeSide(0.38, 1, 19.2, -0.06);
      const choBenThanh = placeSide(0.68, 1, 17.5, -0.06);
      const imperialCitadel = placeSide(0.75, -1, 20.0, 0.85);
      const denHung = placeSide(0.825, 1, 17.0, 0.18);

      // Left Shore Sculpted Biển Đông Curling Waves pushed smoothly out (-12.5..-16.0m)
      const waveConfigs: { t: number; lateral: number; scale: number }[] = [
        { t: 0.06, lateral: 13.0, scale: 1.15 },
        { t: 0.24, lateral: 14.2, scale: 1.18 },
        { t: 0.45, lateral: 15.5, scale: 1.22 },
        { t: 0.62, lateral: 14.0, scale: 1.18 },
        { t: 0.82, lateral: 15.2, scale: 1.2 },
        { t: 0.90, lateral: 16.0, scale: 1.15 },
      ];
      const seaWaves: PlacementItem[] = waveConfigs.map((w) => {
        const placed = placeSide(w.t, -1, w.lateral, -0.46);
        return { pos: placed.pos, rotY: placed.rotY, scale: w.scale };
      });

      // LAYER 3 — PANORAMIC RIGHT KARST MOUNTAIN HORIZON pushed back to +38..+48m
      const peakSpecs: {
        t: number;
        lateral: number;
        scale: number;
        rotOffset: number;
      }[] = [
        { t: 0.04, lateral: 39.0, scale: 1.55, rotOffset: 0.2 },
        { t: 0.15, lateral: 43.0, scale: 1.75, rotOffset: -0.35 },
        { t: 0.26, lateral: 40.5, scale: 1.6, rotOffset: 0.45 },
        { t: 0.37, lateral: 46.5, scale: 1.85, rotOffset: -0.2 },
        { t: 0.48, lateral: 42.0, scale: 1.65, rotOffset: 0.3 },
        { t: 0.59, lateral: 44.5, scale: 1.75, rotOffset: -0.4 },
        { t: 0.70, lateral: 48.0, scale: 1.9, rotOffset: 0.15 },
        { t: 0.81, lateral: 43.5, scale: 1.7, rotOffset: -0.25 },
        { t: 0.92, lateral: 41.0, scale: 1.65, rotOffset: 0.35 },
      ];
      const mountainPeaks: PlacementItem[] = peakSpecs.map((p) => {
        const placed = placeSide(p.t, 1, p.lateral, -0.35);
        return {
          pos: placed.pos,
          rotY: placed.rotY + p.rotOffset,
          scale: p.scale,
        };
      });

      // LAYER 3 — DISTANT BIỂN ĐÔNG ARCHIPELAGO ISLANDS (-44..-56m)
      const islandSpecs: {
        t: number;
        lateral: number;
        scale: number;
        rotOffset: number;
      }[] = [
        { t: 0.08, lateral: 46.0, scale: 1.45, rotOffset: 0.5 },
        { t: 0.24, lateral: 52.0, scale: 1.65, rotOffset: -0.3 },
        { t: 0.42, lateral: 48.0, scale: 1.55, rotOffset: 0.2 },
        { t: 0.60, lateral: 55.0, scale: 1.75, rotOffset: -0.4 },
        { t: 0.76, lateral: 50.0, scale: 1.6, rotOffset: 0.35 },
        { t: 0.92, lateral: 46.0, scale: 1.5, rotOffset: -0.2 },
      ];
      const seaIslands: PlacementItem[] = islandSpecs.map((isl) => {
        const placed = placeSide(isl.t, -1, isl.lateral, -1.8);
        return {
          pos: placed.pos,
          rotY: placed.rotY + isl.rotOffset,
          scale: isl.scale,
        };
      });

      // Layered Soaring Dragons (Left Sky — 2 boulevard + 1 Plaza Finale)
      const dragon1 = placeSide(0.15, -1, 17.0, 9.6);
      const dragon2 = placeSide(0.46, -1, 18.0, 10.8);
      const dragons: FlyingPlacementItem[] = [
        { pos: dragon1.pos, rotY: dragon1.headingY - 0.18, scale: 1.1, phase: 0 },
        { pos: dragon2.pos, rotY: dragon2.headingY - 0.14, scale: 1.18, phase: 1.8 },
      ];

      // Layered Soaring Chim Lạc / Tiên Hạc (Right Sky — 2 boulevard + 1 Plaza Finale)
      const chim1 = placeSide(0.21, 1, 16.5, 10.0);
      const chim2 = placeSide(0.58, 1, 17.5, 11.2);
      const chimLacs: FlyingPlacementItem[] = [
        { pos: chim1.pos, rotY: chim1.headingY + 0.2, scale: 1.12, phase: 0.9 },
        { pos: chim2.pos, rotY: chim2.headingY + 0.16, scale: 1.18, phase: 2.7 },
      ];

      const placements: ThreeLayerPlacements = {
        arcadeBays,
        shophouseClusters,
        doanMon,
        ngoMon,
        imperialCitadel,
        thapRua,
        chuaMotCot,
        cauRong,
        choBenThanh,
        denHung,
        hoianAccentHouses: [
          { ...placeSide(0.52, -1, 16.0, -0.08), scale: 1.0 },
          { ...placeSide(0.59, 1, 16.2, -0.06), scale: 1.02 },
        ],
        peachTrees: [
          { pos: placeSide(0.03, 1, 11.2).pos, rotY: 0.5, scale: 1.0 },
          { pos: placeSide(0.14, 1, 13.0).pos, rotY: 1.9, scale: 1.12 },
          { pos: placeSide(0.29, 1, 13.5).pos, rotY: 3.1, scale: 1.08 },
          { pos: placeSide(0.45, 1, 13.0).pos, rotY: 0.9, scale: 1.02 },
          { pos: placeSide(0.63, 1, 13.2).pos, rotY: 2.4, scale: 1.06 },
          { pos: placeSide(0.77, 1, 13.0).pos, rotY: 4.5, scale: 1.05 },
          { pos: placeSide(0.88, 1, 13.5).pos, rotY: 1.4, scale: 1.08 },
        ],
        seaWaves,
        mountainPeaks,
        seaIslands,
        lotusPillars,
        dragons,
        chimLacs,
        plazaPos: [plazaFrame.point.x, plazaFrame.point.y, plazaFrame.point.z],
        // Stadium +Z entrance portal faces back along -tangent toward approaching boulevard
        stadiumRotY: plazaFrame.headingY + Math.PI,
      };

      const lanternArches = [0.34, 0.48, 0.67, 0.77, 0.85].map((lt) => {
        const frame = getRoadFrameAt(curve, lt);
        return {
          pos: [frame.point.x, frame.point.y, frame.point.z] as [
            number,
            number,
            number,
          ],
          rotY: frame.headingY,
        };
      });

      const collectibles = ROAD_COLLECTIBLES.map((item) => ({
        id: item.id,
        pos: getCollectiblePosition(
          item.seasonId as "xuan" | "ha" | "thu" | "dong",
          curve
        ),
      }));

      const citadelLightPos: [number, number, number] = [
        imperialCitadel.pos[0] - 4,
        imperialCitadel.pos[1] + 6,
        imperialCitadel.pos[2],
      ];

      return { placements, lanternArches, collectibles, citadelLightPos };
    }, [curve]);

  return (
    <group>
      {/* LEFT WORLD ("50 XUỐNG BIỂN"): Shimmering Animated Biển Đông Ocean */}
      <mesh geometry={seaGeometry} material={seaMaterial} receiveShadow />

      {/* RIGHT WORLD ("50 LÊN NON"): Layered Emerald-Jade Mountain Foothills */}
      <mesh geometry={hillGeometry} receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.9} />
      </mesh>

      {/* Glossy Reflective Lacquered / Wet-Stone Boulevard */}
      <mesh geometry={roadGeometry} receiveShadow>
        <meshStandardMaterial
          map={roadTexture ?? undefined}
          color="#FFFFFF"
          roughness={0.16}
          metalness={0.28}
        />
      </mesh>

      {/* Raised Cream Stone Curbs */}
      <mesh geometry={curbGeometry} receiveShadow castShadow>
        <meshStandardMaterial color="#F2E6D0" roughness={0.72} />
      </mesh>

      {/* 3-Layer Dense Sculpted Blender Architecture + Mythic World */}
      <Suspense fallback={null}>
        <ThreeLayerSetpieces placements={placements} era={era} />
      </Suspense>

      {/* Overhead Swaying Glowing Silk Lantern Arches across open segments */}
      {lanternArches.map((arch, idx) => (
        <HoiAnLanternArch
          key={idx}
          position={arch.pos}
          rotationY={arch.rotY}
          isNight={isNight}
        />
      ))}

      {/* Warm Golden Accent Uplight on the Fluted Imperial Citadel */}
      <pointLight
        position={citadelLightPos}
        color="#FFB703"
        intensity={isNight ? 68 : 30}
        distance={28}
        decay={2}
      />

      {/* 4 Interactive 3D Collectible Relics on Golden Pedestals */}
      {collectibles.map((c) => (
        <CollectibleRelic3D
          key={c.id}
          id={c.id}
          position={c.pos}
          collected={collectedIds.includes(c.id)}
          onCollect={onCollectItem}
        />
      ))}
    </group>
  );
}
