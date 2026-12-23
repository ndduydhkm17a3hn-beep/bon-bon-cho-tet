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
  doanMon: "/models/doan-mon.glb",
  ngoMon: "/models/ngo-mon.glb",
  hoianHouse: "/models/hoian-house.glb",
  trongDong: "/models/trong-dong.glb",
  peachTree: "/models/peach-tree.glb",
} as const;

// Preload all Blender anime landmarks so transitions along the road are instant
useGLTF.preload(MODEL_PATHS.doanMon);
useGLTF.preload(MODEL_PATHS.ngoMon);
useGLTF.preload(MODEL_PATHS.hoianHouse);
useGLTF.preload(MODEL_PATHS.trongDong);
useGLTF.preload(MODEL_PATHS.peachTree);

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
   PROCEDURAL ROAD TEXTURE & EXTRUDED CURVED BOULEVARD + ANIME ROLLING HILLS
   ========================================================================= */

function createRoadTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  // Smooth anime twilight slate asphalt
  ctx.fillStyle = "#3D3944";
  ctx.fillRect(0, 0, 256, 512);

  // Delicate painted surface texture
  ctx.fillStyle = "rgba(255, 246, 232, 0.04)";
  for (let i = 0; i < 480; i++) {
    const x = (i * 73) % 256;
    const y = (i * 139) % 512;
    ctx.fillRect(x, y, 2, 2);
  }

  // Warm ivory road edge lines
  ctx.fillStyle = "#FFF5E0";
  ctx.fillRect(10, 0, 8, 512);
  ctx.fillRect(238, 0, 8, 512);

  // Golden festive boulevard center dashes
  ctx.fillStyle = "#FFB703";
  for (let y = 16; y < 512; y += 96) {
    ctx.fillRect(122, y, 12, 54);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 28);
  tex.anisotropy = 4;
  return tex;
}

function buildBoulevardGeometries(curve: THREE.CatmullRomCurve3) {
  const segments = 140;
  const halfRoad = 2.75;
  const curbWidth = 0.36;
  const curbHeight = 0.16;

  const roadPos: number[] = [];
  const roadNorm: number[] = [];
  const roadUvs: number[] = [];
  const roadIndices: number[] = [];

  const curbPos: number[] = [];
  const curbNorm: number[] = [];
  const curbIndices: number[] = [];

  const terrainCols = 14;
  const terrainPos: number[] = [];
  const terrainColors: number[] = [];
  const terrainIndices: number[] = [];

  // Painterly Ghibli / Shinkai seasonal terrain hues
  const springGrass = new THREE.Color("#73BD72");
  const summerGrass = new THREE.Color("#54A968");
  const autumnGrass = new THREE.Color("#D4A154");
  const winterGrass = new THREE.Color("#5A4E7A");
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
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      roadIndices.push(a, b, c, b, d, c);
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
        next
      );
      curbIndices.push(
        baseCurbIdx + 2,
        baseCurbIdx + 3,
        next + 2,
        baseCurbIdx + 3,
        next + 3,
        next + 2
      );
    }

    if (t < 0.35) {
      tempCol.lerpColors(springGrass, summerGrass, t / 0.35);
    } else if (t < 0.65) {
      tempCol.lerpColors(summerGrass, autumnGrass, (t - 0.35) / 0.3);
    } else {
      tempCol.lerpColors(autumnGrass, winterGrass, (t - 0.65) / 0.35);
    }

    for (let c = 0; c <= terrainCols; c++) {
      const u = c / terrainCols;
      const lateral = (u - 0.5) * 144;
      const absLat = Math.abs(lateral);
      const px = point.x + right.x * lateral;
      const pz = point.z + right.z * lateral;

      // Stay flat beneath boulevard + landmark pads (±14m), then rise into rolling anime hills
      const hillMask = THREE.MathUtils.smoothstep(absLat, 14, 42);
      const wave =
        Math.sin(t * 15 + lateral * 0.11) * 2.4 +
        Math.cos(t * 8 - lateral * 0.08) * 1.8;
      const py = point.y - 0.14 + hillMask * (3.6 + wave);

      terrainPos.push(px, py, pz);
      const shade = 0.88 + hillMask * 0.14;
      terrainColors.push(
        tempCol.r * shade,
        tempCol.g * shade,
        tempCol.b * shade
      );
    }

    if (i < segments) {
      const stride = terrainCols + 1;
      const rowA = i * stride;
      const rowB = (i + 1) * stride;
      for (let c = 0; c < terrainCols; c++) {
        terrainIndices.push(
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

  const terrainGeometry = new THREE.BufferGeometry();
  terrainGeometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(terrainPos, 3)
  );
  terrainGeometry.setAttribute(
    "color",
    new THREE.Float32BufferAttribute(terrainColors, 3)
  );
  terrainGeometry.setIndex(terrainIndices);
  terrainGeometry.computeVertexNormals();

  return { roadGeometry, curbGeometry, terrainGeometry };
}

/* =========================================================================
   BLENDER SCULPTED ANIME .GLB LANDMARK WRAPPERS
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

/** Màn 5 & 6 Sanctuary: Elevated Terrace + Rotating Blender Sculpted Trống Đồng Đông Sơn (.glb) */
function TrongDongPlazaGLB({
  position,
  era,
}: {
  position: [number, number, number];
  era: "2026" | "2027";
}) {
  const { scene } = useGLTF(MODEL_PATHS.trongDong);
  const clonedDrum = useMemo(() => cloneWithShadows(scene), [scene]);
  const discRef = useRef<THREE.Group | null>(null);

  useFrame((_, delta) => {
    if (discRef.current) {
      discRef.current.rotation.y += Math.min(delta, 0.05) * 0.14;
    }
  });

  const isNight = era === "2027";

  return (
    <group position={position}>
      {/* Wide Terraced Stone Sanctuary Apron beneath the Drum */}
      <mesh position={[0, -0.58, 0]} receiveShadow>
        <cylinderGeometry args={[13.6, 15.4, 0.7, 48]} />
        <meshStandardMaterial
          color={isNight ? "#261E4A" : "#E8DCC5"}
          roughness={0.78}
        />
      </mesh>

      {/* Luminous Brushed-Gold Sanctuary Perimeter Ring */}
      <mesh position={[0, -0.21, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[12.8, 13.45, 48]} />
        <meshStandardMaterial
          color="#FFB703"
          emissive="#FFB703"
          emissiveIntensity={isNight ? 0.72 : 0.25}
          metalness={0.78}
          roughness={0.26}
        />
      </mesh>

      {/* Slowly Rotating Blender Sculpted Trống Đồng Đông Sơn Disc (D=14m, H=0.83m -> top flush at Y=0) */}
      <group ref={discRef} position={[0, -0.8, 0]}>
        <primitive object={clonedDrum} scale={[1.12, 0.96, 1.12]} />
      </group>

      {/* 8 Graceful Perimeter Festive Lantern Pillars */}
      {Array.from({ length: 8 }, (_, idx) => {
        const angle = (idx / 8) * Math.PI * 2 + Math.PI / 8;
        const r = 12.2;
        return (
          <group
            key={idx}
            position={[Math.cos(angle) * r, -0.22, Math.sin(angle) * r]}
          >
            <mesh position={[0, 1.75, 0]} castShadow>
              <cylinderGeometry args={[0.09, 0.13, 3.5, 10]} />
              <meshStandardMaterial color="#7A1C24" roughness={0.45} />
            </mesh>
            <mesh position={[0, 3.62, 0]} scale={[1, 1.24, 1]}>
              <sphereGeometry args={[0.38, 16, 14]} />
              <meshStandardMaterial
                color={idx % 2 === 0 ? "#FFB703" : "#E63946"}
                emissive={idx % 2 === 0 ? "#FFD166" : "#FF4D5A"}
                emissiveIntensity={isNight ? 2.2 : 1.05}
                roughness={0.3}
              />
            </mesh>
          </group>
        );
      })}

      {/* Warm Sanctuary Uplight */}
      <pointLight
        position={[0, 4.8, 0]}
        color={isNight ? "#FFD166" : "#FFF3D6"}
        intensity={isNight ? 80 : 32}
        distance={30}
        decay={2}
      />
    </group>
  );
}

/** Overhead Swaying Glowing 3D Silk Lantern Arch (Phố Cổ Hội An & 29 Tết Flower Market) */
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
   4 REFINED INTERACTIVE 3D COLLECTIBLE RELICS ON GOLDEN PEDESTALS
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
      {/* Sleek Tapered Antique-Gold Pedestal */}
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

      {/* Sculpted Smooth 3D Relic Icon */}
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
   BLENDER GLB LANDMARK LAYER (mounted inside local Suspense)
   ========================================================================= */

interface LandmarkPlacements {
  doanMon: { pos: [number, number, number]; rotY: number };
  ngoMon: { pos: [number, number, number]; rotY: number };
  hoianHouses: { pos: [number, number, number]; rotY: number; scale: number }[];
  dongHouses: { pos: [number, number, number]; rotY: number; scale: number }[];
  peachTrees: { pos: [number, number, number]; rotY: number; scale: number }[];
  plazaPos: [number, number, number];
}

function SculptedLandmarksLayer({
  placements,
  era,
}: {
  placements: LandmarkPlacements;
  era: "2026" | "2027";
}) {
  return (
    <group>
      {/* Xuân: Hoàng Thành Thăng Long — Đoan Môn (.glb) */}
      <ClonedGltfAsset
        url={MODEL_PATHS.doanMon}
        position={placements.doanMon.pos}
        rotationY={placements.doanMon.rotY}
        scale={1.08}
      />

      {/* Hạ: Kinh Thành Huế — Ngọ Môn & Lầu Ngũ Phụng (.glb) */}
      <ClonedGltfAsset
        url={MODEL_PATHS.ngoMon}
        position={placements.ngoMon.pos}
        rotationY={placements.ngoMon.rotY}
        scale={1.05}
      />

      {/* Thu: Phố Cổ Hội An Shophouses (.glb) flanking both sides of the street */}
      {placements.hoianHouses.map((house, idx) => (
        <ClonedGltfAsset
          key={`hoian-${idx}`}
          url={MODEL_PATHS.hoianHouse}
          position={house.pos}
          rotationY={house.rotY}
          scale={house.scale}
        />
      ))}

      {/* Đông: Warm Glowing 29 Tết Shophouses (.glb) */}
      {placements.dongHouses.map((house, idx) => (
        <ClonedGltfAsset
          key={`dong-${idx}`}
          url={MODEL_PATHS.hoianHouse}
          position={house.pos}
          rotationY={house.rotY}
          scale={house.scale}
        />
      ))}

      {/* Blooming Anime Peach Blossom Trees (.glb) across Intro, Xuân, Hạ & Đông Flower Market */}
      {placements.peachTrees.map((tree, idx) => (
        <ClonedGltfAsset
          key={`peach-${idx}`}
          url={MODEL_PATHS.peachTree}
          position={tree.pos}
          rotationY={tree.rotY}
          scale={tree.scale}
        />
      ))}

      {/* Màn 5 & 6 Sanctuary: Rotating Sculpted Trống Đồng Đông Sơn Plaza (.glb) */}
      <TrongDongPlazaGLB position={placements.plazaPos} era={era} />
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

  const { roadGeometry, curbGeometry, terrainGeometry } = useMemo(
    () => buildBoulevardGeometries(curve),
    [curve]
  );

  const roadTexture = useMemo(() => createRoadTexture(), []);

  useEffect(() => {
    return () => {
      roadGeometry.dispose();
      curbGeometry.dispose();
      terrainGeometry.dispose();
      roadTexture?.dispose();
    };
  }, [roadGeometry, curbGeometry, terrainGeometry, roadTexture]);

  const { glbPlacements, lanternArches, collectibles, marketLightPos } =
    useMemo(() => {
      const placeSide = (
        t: number,
        side: -1 | 1,
        lateral: number,
        yOffset = -0.06
      ) => {
        const { point, right } = getRoadFrameAt(curve, t);
        const pos: [number, number, number] = [
          point.x + right.x * side * lateral,
          point.y + yOffset,
          point.z + right.z * side * lateral,
        ];
        // Front of Blender glTF assets faces +Z -> aim toward the road center
        const rotY = Math.atan2(-right.x * side, -right.z * side);
        return { pos, rotY };
      };

      const plazaFrame = getRoadFrameAt(curve, SEASON_STOPS.plaza.center);
      const marketFrame = getRoadFrameAt(curve, 0.77);

      const glbPlacements: LandmarkPlacements = {
        doanMon: placeSide(0.16, -1, 14.5),
        ngoMon: placeSide(0.37, 1, 15.8),
        hoianHouses: [
          { ...placeSide(0.525, -1, 10.6), scale: 0.96 },
          { ...placeSide(0.555, 1, 10.6), scale: 1.04 },
          { ...placeSide(0.595, -1, 10.8), scale: 1.02 },
          { ...placeSide(0.625, 1, 10.6), scale: 0.95 },
          { ...placeSide(0.655, -1, 10.8), scale: 0.98 },
        ],
        dongHouses: [
          { ...placeSide(0.74, -1, 11.2), scale: 1.0 },
          { ...placeSide(0.79, 1, 11.4), scale: 1.06 },
        ],
        peachTrees: [
          // Intro & Xuân blooming sakura/đào boulevard
          { pos: placeSide(0.028, -1, 6.4).pos, rotY: 0.4, scale: 0.95 },
          { pos: placeSide(0.042, 1, 6.8).pos, rotY: 2.1, scale: 0.88 },
          { pos: placeSide(0.095, 1, 8.8).pos, rotY: 1.2, scale: 1.12 },
          { pos: placeSide(0.125, -1, 9.2).pos, rotY: 3.4, scale: 0.92 },
          { pos: placeSide(0.205, -1, 9.4).pos, rotY: 4.8, scale: 1.14 },
          { pos: placeSide(0.245, 1, 8.8).pos, rotY: 0.9, scale: 0.98 },
          // Hạ lush flowering trees framing Ngọ Môn
          { pos: placeSide(0.315, -1, 9.6).pos, rotY: 2.6, scale: 1.06 },
          { pos: placeSide(0.435, -1, 9.2).pos, rotY: 5.1, scale: 1.02 },
          { pos: placeSide(0.46, 1, 9.5).pos, rotY: 1.7, scale: 0.94 },
          // Đông 29 Tết flower market blossom grove
          { pos: placeSide(0.71, 1, 8.6).pos, rotY: 3.1, scale: 1.05 },
          { pos: placeSide(0.765, 1, 8.4).pos, rotY: 0.6, scale: 0.92 },
          { pos: placeSide(0.815, -1, 8.8).pos, rotY: 4.2, scale: 1.1 },
          { pos: placeSide(0.845, 1, 8.6).pos, rotY: 2.3, scale: 0.96 },
        ],
        plazaPos: [plazaFrame.point.x, plazaFrame.point.y, plazaFrame.point.z],
      };

      const lanternArches = [0.53, 0.575, 0.62, 0.655, 0.765].map((lt) => {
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

      const marketLightPos: [number, number, number] = [
        marketFrame.point.x,
        marketFrame.point.y + 4.2,
        marketFrame.point.z,
      ];

      return { glbPlacements, lanternArches, collectibles, marketLightPos };
    }, [curve]);

  return (
    <group>
      {/* Rolling Anime Meadow Terrain */}
      <mesh geometry={terrainGeometry} receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.92} />
      </mesh>

      {/* Curved Boulevard Asphalt Ribbon */}
      <mesh geometry={roadGeometry} receiveShadow>
        <meshStandardMaterial
          map={roadTexture ?? undefined}
          color="#FFFFFF"
          roughness={0.8}
          metalness={0.06}
        />
      </mesh>

      {/* Raised Cream Stone Curbs */}
      <mesh geometry={curbGeometry} receiveShadow castShadow>
        <meshStandardMaterial color="#F2E6D0" roughness={0.76} />
      </mesh>

      {/* Sculpted Blender Anime Landmarks, Peach Trees & Trống Đồng Plaza (.glb) */}
      <Suspense fallback={null}>
        <SculptedLandmarksLayer placements={glbPlacements} era={era} />
      </Suspense>

      {/* Overhead Swaying Glowing Silk Lantern Arches (Hội An + Chợ Hoa 29 Tết) */}
      {lanternArches.map((arch, idx) => (
        <HoiAnLanternArch
          key={idx}
          position={arch.pos}
          rotationY={arch.rotY}
          isNight={isNight}
        />
      ))}

      {/* Warm Festive Glow at 29 Tết Flower Market */}
      <pointLight
        position={marketLightPos}
        color="#FFB703"
        intensity={isNight ? 48 : 22}
        distance={22}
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
