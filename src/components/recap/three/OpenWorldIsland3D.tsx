"use client";

import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import type { SeasonId } from "@/types/recap";
import type { CollectibleId } from "@/data/cultural-collectibles";
import {
  WORLD_RADIUS,
  WORLD_ZONES,
  type WorldZoneId,
} from "@/components/recap/three/openWorldConfig";

export interface OpenWorldIsland3DProps {
  era: "2026" | "2027";
  activeZoneId: WorldZoneId;
  unlockedSeals: SeasonId[];
  collectedIds: CollectibleId[];
  onCollectItem: (id: CollectibleId) => void;
}

const ISLAND_MODELS = {
  stadium: "/models/trong-dong-stadium.glb",
  drum: "/models/trong-dong.glb",
  pleatedFan: "/models/pleated-fan-stage.glb",
  doanMon: "/models/doan-mon.glb",
  ngoMon: "/models/ngo-mon.glb",
  hoianHouse: "/models/hoian-house.glb",
  imperialCitadel: "/models/imperial-citadel.glb",
  shophouseCluster: "/models/shophouse-cluster.glb",
  peachTree: "/models/peach-tree.glb",
  seaWave: "/models/sea-wave.glb",
  mountainPeak: "/models/mountain-peak.glb",
  lotusPillar: "/models/lotus-pillar.glb",
  dragonLayered: "/models/dragon-layered.glb",
  chimLacLayered: "/models/chim-lac-layered.glb",
  thapRua: "/models/thap-rua.glb",
  chuaMotCot: "/models/chua-mot-cot.glb",
  cauRong: "/models/cau-rong.glb",
  choBenThanh: "/models/cho-ben-thanh.glb",
  denHung: "/models/den-hung.glb",
} as const;

Object.values(ISLAND_MODELS).forEach((url) => {
  useGLTF.preload(url);
});

function cloneWithShadows(scene: THREE.Object3D): THREE.Object3D {
  const cloned = scene.clone(true);
  cloned.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    }
  });
  return cloned;
}

/* =========================================================================
   SURROUNDING BIỂN ĐÔNG OCEAN SHADER (RADIUS 230m)
   ========================================================================= */

const OCEAN_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  varying vec3 vWorldPos;
  varying float vWave;

  void main() {
    vec3 pos = position;
    float dist = length(pos.xz);
    float mask = smoothstep(50.0, 68.0, dist);
    float swell = sin(pos.x * 0.14 + uTime * 1.2) * 0.28
                + cos(pos.z * 0.12 - uTime * 0.95) * 0.22;
    pos.y += swell * mask;
    vWave = swell;
    vec4 wp = modelMatrix * vec4(pos, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const OCEAN_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uNight;
  varying vec3 vWorldPos;
  varying float vWave;

  void main() {
    float dist = length(vWorldPos.xz);
    float depthMix = smoothstep(52.0, 120.0, dist);

    vec3 shallowDay = vec3(0.10, 0.72, 0.68);
    vec3 deepDay    = vec3(0.05, 0.32, 0.54);
    vec3 shallowNit = vec3(0.08, 0.28, 0.44);
    vec3 deepNit    = vec3(0.04, 0.08, 0.25);

    vec3 col = mix(
      mix(shallowDay, shallowNit, uNight),
      mix(deepDay, deepNit, uNight),
      depthMix
    );

    float r1 = sin(vWorldPos.x * 0.32 + uTime * 1.8 + sin(vWorldPos.z * 0.18));
    float r2 = cos(vWorldPos.z * 0.28 - uTime * 1.5 + vWorldPos.x * 0.15);
    float shimmer = smoothstep(0.65, 0.98, (r1 + r2) * 0.25 + 0.5);
    vec3 glintCol = mix(vec3(1.0, 0.95, 0.8), vec3(1.0, 0.84, 0.48), uNight);
    col += glintCol * shimmer * (0.28 + 0.15 * uNight);

    // Gentle surf ring hugging the circular island shore (r ~ 54m)
    float shoreFoam = (1.0 - smoothstep(53.0, 58.5, dist)) * (0.65 + 0.35 * sin(atan(vWorldPos.z, vWorldPos.x) * 24.0 + uTime * 2.2));
    float crest = smoothstep(0.24, 0.42, vWave) * 0.2;
    col = mix(col, vec3(0.94, 0.99, 0.98), clamp(shoreFoam * 0.72 + crest, 0.0, 0.8));

    gl_FragColor = vec4(col, 0.98);
  }
`;

/* =========================================================================
   HELPER ASSET COMPONENTS
   ========================================================================= */

function ClonedAsset({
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

function CirclingSkyCreature({
  url,
  orbitCenter,
  orbitRadius,
  height,
  speed,
  phase,
  scale = 1.15,
}: {
  url: string;
  orbitCenter: [number, number];
  orbitRadius: number;
  height: number;
  speed: number;
  phase: number;
  scale?: number;
}) {
  const { scene } = useGLTF(url);
  const cloned = useMemo(() => cloneWithShadows(scene), [scene]);
  const groupRef = useRef<THREE.Group | null>(null);

  useFrame((state) => {
    const g = groupRef.current;
    if (!g) return;
    const t = state.clock.getElapsedTime();
    const angle = t * speed + phase;
    const x = orbitCenter[0] + Math.cos(angle) * orbitRadius;
    const z = orbitCenter[1] + Math.sin(angle) * orbitRadius;
    const y = height + Math.sin(t * 1.3 + phase) * 1.1;

    g.position.set(x, y, z);
    // Tangent along circular path: (-sin(angle), 0, cos(angle)) * sign(speed)
    const dirSign = speed >= 0 ? 1 : -1;
    g.rotation.y = Math.atan2(-Math.sin(angle) * dirSign, Math.cos(angle) * dirSign);
    g.rotation.z = -dirSign * 0.16;
  });

  return (
    <group ref={groupRef} scale={scale}>
      <primitive object={cloned} />
    </group>
  );
}

function RotatingCenterDrum() {
  const { scene } = useGLTF(ISLAND_MODELS.drum);
  const cloned = useMemo(() => cloneWithShadows(scene), [scene]);
  const ref = useRef<THREE.Group | null>(null);

  useFrame((_, delta) => {
    if (ref.current) {
      ref.current.rotation.y += Math.min(delta, 0.05) * 0.14;
    }
  });

  return (
    <group ref={ref} position={[0, -0.76, 0]}>
      <primitive object={cloned} scale={[1.15, 0.96, 1.15]} />
    </group>
  );
}

/* =========================================================================
   4 GLOWING ZONE BEACONS & 4 CLICKABLE 3D COLLECTIBLE RELICS
   ========================================================================= */

function ZoneBeacon({
  position,
  color,
  isActive,
  isUnlocked,
}: {
  position: [number, number, number];
  color: string;
  isActive: boolean;
  isUnlocked: boolean;
}) {
  const ringRef = useRef<THREE.Mesh | null>(null);
  const beamRef = useRef<THREE.Mesh | null>(null);

  useFrame((state) => {
    const t = state.clock.getElapsedTime();
    if (ringRef.current) {
      ringRef.current.rotation.z = t * 0.7;
      const pulse = 1 + Math.sin(t * 2.4) * 0.08;
      ringRef.current.scale.setScalar(pulse);
    }
    if (beamRef.current) {
      const mat = beamRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity =
        (isActive ? 0.24 : 0.13) + Math.sin(t * 2.2) * 0.04;
    }
  });

  const displayColor = isUnlocked ? "#2EC4B6" : color;

  return (
    <group position={position}>
      {/* Floor Glowing Seal Ring */}
      <mesh
        ref={ringRef}
        position={[0, 0.09, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
      >
        <ringGeometry args={[2.1, 2.55, 36]} />
        <meshBasicMaterial
          color={displayColor}
          transparent
          opacity={isUnlocked ? 0.85 : 0.7}
          side={THREE.DoubleSide}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>

      {/* Soft Vertical Translucent Light Pillar */}
      <mesh ref={beamRef} position={[0, 5.2, 0]}>
        <cylinderGeometry args={[0.9, 1.85, 10.4, 20, 1, true]} />
        <meshBasicMaterial
          color={displayColor}
          transparent
          opacity={0.16}
          side={THREE.DoubleSide}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}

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
        (collected ? 0.65 : 1.1) + Math.sin(t * 2.1 + position[0]) * 0.14;
      floatRef.current.rotation.y += dt * (hovered ? 1.8 : 0.72);
      const targetScale = collected ? 0.55 : hovered ? 1.2 : 1.05;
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
    if (!collected) onCollect(id);
  };

  return (
    <group position={position}>
      <mesh position={[0, 0.2, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.62, 0.78, 0.4, 24]} />
        <meshStandardMaterial
          color={collected ? "#1B998B" : "#E8B038"}
          metalness={0.74}
          roughness={0.26}
        />
      </mesh>
      <mesh
        ref={ringRef}
        position={[0, 0.44, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
      >
        <ringGeometry args={[0.72, 0.92, 32]} />
        <meshBasicMaterial
          color={collected ? "#2EC4B6" : "#FFD166"}
          side={THREE.DoubleSide}
          transparent
          opacity={collected ? 0.5 : hovered ? 0.95 : 0.75}
        />
      </mesh>

      <group
        ref={floatRef}
        position={[0, 1.1, 0]}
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
              <boxGeometry args={[0.88, 0.34, 0.88]} />
              <meshStandardMaterial
                color="#1B998B"
                emissive="#1B998B"
                emissiveIntensity={hovered ? 0.5 : 0.2}
                roughness={0.42}
              />
            </mesh>
            <mesh>
              <boxGeometry args={[0.92, 0.36, 0.1]} />
              <meshStandardMaterial color="#F5DEB3" roughness={0.5} />
            </mesh>
            <mesh>
              <boxGeometry args={[0.1, 0.36, 0.92]} />
              <meshStandardMaterial color="#F5DEB3" roughness={0.5} />
            </mesh>
          </group>
        )}

        {id === "ca-phe-non-la" && (
          <group>
            <mesh position={[-0.22, 0, 0]} castShadow>
              <cylinderGeometry args={[0.22, 0.17, 0.56, 18]} />
              <meshStandardMaterial color="#5C3A21" roughness={0.22} />
            </mesh>
            <mesh position={[-0.22, 0.36, 0]} castShadow>
              <cylinderGeometry args={[0.24, 0.21, 0.26, 18]} />
              <meshStandardMaterial color="#E5E7EB" metalness={0.86} roughness={0.18} />
            </mesh>
            <mesh position={[0.3, 0.22, 0.08]} rotation={[0.24, 0, -0.44]} castShadow>
              <coneGeometry args={[0.54, 0.32, 28]} />
              <meshStandardMaterial color="#F5DC93" roughness={0.6} />
            </mesh>
          </group>
        )}

        {id === "den-long-banh-com" && (
          <group>
            <mesh scale={[1, 1.24, 1]} castShadow>
              <sphereGeometry args={[0.46, 22, 18]} />
              <meshStandardMaterial
                color="#E63946"
                emissive="#FF6B2B"
                emissiveIntensity={hovered ? 1.5 : 0.95}
                roughness={0.3}
              />
            </mesh>
            <mesh position={[0, 0.54, 0]}>
              <cylinderGeometry args={[0.16, 0.16, 0.1, 16]} />
              <meshStandardMaterial color="#FFD166" metalness={0.78} roughness={0.22} />
            </mesh>
          </group>
        )}

        {id === "gom-bat-trang-pho" && (
          <group>
            <mesh castShadow>
              <sphereGeometry args={[0.4, 24, 20]} />
              <meshStandardMaterial color="#FFFDF7" roughness={0.18} />
            </mesh>
            <mesh>
              <torusGeometry args={[0.38, 0.05, 12, 28]} />
              <meshStandardMaterial color="#1D4E89" roughness={0.18} />
            </mesh>
            <mesh position={[0, 0.44, 0]} castShadow>
              <cylinderGeometry args={[0.18, 0.13, 0.42, 20]} />
              <meshStandardMaterial color="#FFFDF7" roughness={0.18} />
            </mesh>
          </group>
        )}
      </group>
    </group>
  );
}

/* =========================================================================
   DENSE OPEN-WORLD BLENDER .GLB SETPIECES LAYER
   ========================================================================= */

function IslandSculptedAssets({ era }: { era: "2026" | "2027" }) {
  const isNight = era === "2027";

  const shophouses = useMemo<
    { pos: [number, number, number]; rotY: number; scale: number }[]
  >(
    () => [
      { pos: [-10, 0, 44], rotY: Math.PI * 0.52, scale: 0.98 },
      { pos: [12, 0, 44], rotY: -Math.PI * 0.48, scale: 0.98 },
      { pos: [-44, 0, 26], rotY: Math.PI * 0.15, scale: 0.95 },
      { pos: [44, 0, 22], rotY: -Math.PI * 0.18, scale: 0.96 },
      { pos: [-16, 0, -42], rotY: Math.PI * 0.46, scale: 1.0 },
      { pos: [18, 0, -42], rotY: -Math.PI * 0.46, scale: 1.0 },
    ],
    []
  );

  const lotusPillars = useMemo<[number, number, number][]>(
    () => [
      // Radiating avenue pairs
      [-5.5, 0, 18],
      [5.5, 0, 18],
      [-14, 0, 12],
      [-19, 0, 18],
      [-18, 0, -2],
      [-25, 0, -4],
      [18, 0, -1],
      [25, 0, -3],
      [13, 0, 13],
      [18, 0, 19],
      // Perimeter ring lamps
      [-32, 0, 32],
      [32, 0, 32],
      [-36, 0, -24],
      [36, 0, -24],
      [0, 0, 39],
      [0, 0, -39],
    ],
    []
  );

  const peachTrees = useMemo<
    { pos: [number, number, number]; rotY: number; scale: number }[]
  >(
    () => [
      // Khu Bắc Bộ blossom grove
      { pos: [-16, 0, 29], rotY: 0.4, scale: 1.05 },
      { pos: [-29, 0, 34], rotY: 1.9, scale: 1.15 },
      { pos: [-31, 0, 16], rotY: 3.1, scale: 0.96 },
      { pos: [-12, 0, 34], rotY: 2.2, scale: 1.0 },
      // Khu Đông & Non Cao accent trees
      { pos: [30, 0, 14], rotY: 0.9, scale: 1.08 },
      { pos: [35, 0, -14], rotY: 4.1, scale: 1.02 },
      { pos: [16, 0, -26], rotY: 1.5, scale: 1.1 },
      { pos: [12, 0, 34], rotY: 2.8, scale: 1.0 },
      // Stadium flanking blossoms
      { pos: [-19, 0, 8], rotY: 0.6, scale: 0.95 },
      { pos: [19, 0, 8], rotY: 3.7, scale: 0.95 },
      { pos: [-18, 0, -18], rotY: 2.4, scale: 1.04 },
      { pos: [18, 0, -18], rotY: 5.1, scale: 1.04 },
    ],
    []
  );

  const seaWaves = useMemo<
    { pos: [number, number, number]; rotY: number; scale: number }[]
  >(
    () => [
      { pos: [-54, -0.5, -18], rotY: Math.PI * 0.4, scale: 1.25 },
      { pos: [-56, -0.5, 0], rotY: Math.PI * 0.5, scale: 1.3 },
      { pos: [-54, -0.5, 18], rotY: Math.PI * 0.62, scale: 1.22 },
      { pos: [-44, -0.5, -38], rotY: Math.PI * 0.25, scale: 1.25 },
      { pos: [-42, -0.5, 38], rotY: Math.PI * 0.75, scale: 1.2 },
      { pos: [-20, -0.5, 54], rotY: Math.PI * 0.9, scale: 1.2 },
    ],
    []
  );

  const mountains = useMemo<
    { pos: [number, number, number]; rotY: number; scale: number }[]
  >(
    () => [
      // Eastern & Northern Non Cao karst skyline
      { pos: [58, -0.5, -24], rotY: -1.1, scale: 1.55 },
      { pos: [60, -0.5, -4], rotY: -1.6, scale: 1.7 },
      { pos: [56, -0.5, 18], rotY: -2.0, scale: 1.45 },
      { pos: [44, -0.5, -46], rotY: -0.7, scale: 1.75 },
      { pos: [18, -0.5, -60], rotY: -0.25, scale: 1.85 },
      { pos: [-16, -0.5, -60], rotY: 0.3, scale: 1.8 },
      { pos: [-44, -0.5, -48], rotY: 0.8, scale: 1.55 },
      // Distant Biển Đông archipelago karst islands sealing 360° horizon
      { pos: [-78, -1.6, -24], rotY: 1.2, scale: 1.65 },
      { pos: [-82, -1.6, 12], rotY: 1.6, scale: 1.55 },
      { pos: [-56, -1.6, 62], rotY: 2.3, scale: 1.5 },
      { pos: [58, -1.6, 56], rotY: -2.5, scale: 1.5 },
      { pos: [0, -1.6, 78], rotY: Math.PI, scale: 1.65 },
    ],
    []
  );

  return (
    <group>
      {/* ================= CENTER: SÂN VẬN ĐỘNG TRỐNG ĐỒNG + 36m PLEATED FAN ================= */}
      <ClonedAsset url={ISLAND_MODELS.stadium} position={[0, -0.02, 0]} rotationY={0} scale={1.0} />
      <RotatingCenterDrum />
      <ClonedAsset
        url={ISLAND_MODELS.pleatedFan}
        position={[0, 1.5, -26]}
        rotationY={0}
        scale={1.1}
      />
      <pointLight
        position={[0, 10, -18]}
        color="#FFD166"
        intensity={isNight ? 140 : 80}
        distance={46}
        decay={1.8}
      />

      {/* ================= KHU BẮC BỘ (xuan, NW) ================= */}
      {/* Glowing Lotus Lake Inlet holding Tháp Rùa */}
      <mesh position={[-35, 0.05, 26]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[8.4, 36]} />
        <meshStandardMaterial
          color="#168A84"
          emissive="#0F5257"
          emissiveIntensity={isNight ? 0.45 : 0.15}
          roughness={0.14}
          metalness={0.35}
        />
      </mesh>
      <ClonedAsset
        url={ISLAND_MODELS.thapRua}
        position={[-35, -0.08, 26]}
        rotationY={Math.atan2(35, -26)}
        scale={1.04}
      />
      <ClonedAsset
        url={ISLAND_MODELS.chuaMotCot}
        position={[-20, 0, 36]}
        rotationY={Math.atan2(20, -36)}
        scale={1.05}
      />
      <ClonedAsset
        url={ISLAND_MODELS.doanMon}
        position={[-38, 0, 12]}
        rotationY={Math.atan2(38, -12)}
        scale={1.04}
      />

      {/* ================= KHU BIỂN ĐÔNG (ha, W) ================= */}
      <ClonedAsset
        url={ISLAND_MODELS.cauRong}
        position={[-47, -0.42, -10]}
        rotationY={Math.PI * 0.08}
        scale={1.08}
      />
      <ClonedAsset
        url={ISLAND_MODELS.ngoMon}
        position={[-32, 0, -26]}
        rotationY={Math.atan2(32, 26)}
        scale={1.04}
      />

      {/* ================= KHU NON CAO & PHƯƠNG NAM (thu, E) ================= */}
      <ClonedAsset
        url={ISLAND_MODELS.choBenThanh}
        position={[39, 0, 4]}
        rotationY={Math.atan2(-39, -4)}
        scale={1.0}
      />
      <ClonedAsset
        url={ISLAND_MODELS.hoianHouse}
        position={[29, 0, -21]}
        rotationY={Math.atan2(-29, 21)}
        scale={1.02}
      />
      <ClonedAsset
        url={ISLAND_MODELS.imperialCitadel}
        position={[24, 0.35, -35]}
        rotationY={Math.atan2(-24, 35)}
        scale={1.08}
      />
      <ClonedAsset
        url={ISLAND_MODELS.denHung}
        position={[42, 0.15, -18]}
        rotationY={Math.atan2(-42, 18)}
        scale={1.04}
      />

      {/* ================= PERIMETER DENSITY: SHOPHOUSES, LOTUS PILLARS, PEACH TREES ================= */}
      {shophouses.map((s, i) => (
        <ClonedAsset
          key={`shop-${i}`}
          url={ISLAND_MODELS.shophouseCluster}
          position={s.pos}
          rotationY={s.rotY}
          scale={s.scale}
        />
      ))}

      {lotusPillars.map((pos, i) => (
        <ClonedAsset
          key={`lamp-${i}`}
          url={ISLAND_MODELS.lotusPillar}
          position={pos}
          scale={0.94}
        />
      ))}

      {peachTrees.map((t, i) => (
        <ClonedAsset
          key={`tree-${i}`}
          url={ISLAND_MODELS.peachTree}
          position={t.pos}
          rotationY={t.rotY}
          scale={t.scale}
        />
      ))}

      {/* ================= COASTAL WAVES & 360° KARST HORIZON ================= */}
      {seaWaves.map((w, i) => (
        <ClonedAsset
          key={`wave-${i}`}
          url={ISLAND_MODELS.seaWave}
          position={w.pos}
          rotationY={w.rotY}
          scale={w.scale}
        />
      ))}

      {mountains.map((m, i) => (
        <ClonedAsset
          key={`mtn-${i}`}
          url={ISLAND_MODELS.mountainPeak}
          position={m.pos}
          rotationY={m.rotY}
          scale={m.scale}
        />
      ))}

      {/* ================= SOARING LAYERED DRAGONS (W) & CHIM LẠC (E) ================= */}
      <CirclingSkyCreature
        url={ISLAND_MODELS.dragonLayered}
        orbitCenter={[-26, -6]}
        orbitRadius={15}
        height={14.5}
        speed={0.22}
        phase={0.4}
        scale={1.15}
      />
      <CirclingSkyCreature
        url={ISLAND_MODELS.dragonLayered}
        orbitCenter={[-8, -4]}
        orbitRadius={20}
        height={16.5}
        speed={0.18}
        phase={3.1}
        scale={1.2}
      />
      <CirclingSkyCreature
        url={ISLAND_MODELS.chimLacLayered}
        orbitCenter={[26, -6]}
        orbitRadius={15}
        height={15.0}
        speed={-0.24}
        phase={1.2}
        scale={1.15}
      />
      <CirclingSkyCreature
        url={ISLAND_MODELS.chimLacLayered}
        orbitCenter={[8, -4]}
        orbitRadius={20}
        height={17.0}
        speed={-0.19}
        phase={4.3}
        scale={1.2}
      />
    </group>
  );
}

/* =========================================================================
   MAIN EXPORT: OpenWorldIsland3D
   ========================================================================= */

const COLLECTIBLE_PLACEMENTS: readonly {
  id: CollectibleId;
  pos: [number, number, number];
}[] = [
  { id: "banh-chung-tra-sen", pos: [-26, 0, 26] }, // Khu Bắc Bộ (xuan)
  { id: "ca-phe-non-la", pos: [-33, 0, -4] }, // Biển Đông (ha)
  { id: "den-long-banh-com", pos: [31, 0, -10] }, // Non Cao & Phương Nam (thu)
  { id: "gom-bat-trang-pho", pos: [17, 0, 26] }, // Đại Sảnh Ảnh (dong)
];

export function OpenWorldIsland3D({
  era,
  activeZoneId,
  unlockedSeals,
  collectedIds,
  onCollectItem,
}: OpenWorldIsland3DProps) {
  const isNight = era === "2027";
  const nightBlendRef = useRef(0);

  const oceanGeometry = useMemo(
    () => new THREE.CircleGeometry(230, 72),
    []
  );
  const oceanMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uNight: { value: 0 },
        },
        vertexShader: OCEAN_VERTEX_SHADER,
        fragmentShader: OCEAN_FRAGMENT_SHADER,
        transparent: true,
      }),
    []
  );

  // Rotate CircleGeometry once into XZ plane
  useMemo(() => {
    oceanGeometry.rotateX(-Math.PI / 2);
  }, [oceanGeometry]);

  useEffect(() => {
    return () => {
      oceanGeometry.dispose();
      oceanMaterial.dispose();
    };
  }, [oceanGeometry, oceanMaterial]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    oceanMaterial.uniforms.uTime.value = state.clock.getElapsedTime();
    nightBlendRef.current = THREE.MathUtils.lerp(
      nightBlendRef.current,
      isNight ? 1 : 0,
      1 - Math.exp(-3.0 * dt)
    );
    oceanMaterial.uniforms.uNight.value = nightBlendRef.current;
  });

  // 4 wide radiating festival avenues connecting center plaza to xuan, ha, thu, dong
  const radiatingAvenues = useMemo(() => {
    return WORLD_ZONES.filter((z) => z.id !== "plaza").map((zone) => {
      const [zx, , zz] = zone.position;
      const len = Math.hypot(zx, zz);
      const angle = Math.atan2(zx, zz);
      return {
        id: zone.id,
        midPos: [zx * 0.5, 0.03, zz * 0.5] as [number, number, number],
        length: len + 4,
        rotY: angle,
      };
    });
  }, []);

  return (
    <group>
      {/* SURROUNDING BIỂN ĐÔNG ANIMATED OCEAN (230m radius) */}
      <mesh
        geometry={oceanGeometry}
        material={oceanMaterial}
        position={[0, -0.55, 0]}
        receiveShadow
      />

      {/* MAIN CIRCULAR FESTIVAL ISLAND BASE (radius 54m, Y = 0 top) */}
      <mesh position={[0, -0.45, 0]} receiveShadow>
        <cylinderGeometry args={[WORLD_RADIUS, WORLD_RADIUS + 2.4, 0.9, 64]} />
        <meshStandardMaterial
          color={isNight ? "#2C354C" : "#4E9F65"}
          roughness={0.88}
        />
      </mesh>

      {/* Warm Stone Coastal Embankment Rim */}
      <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <ringGeometry args={[WORLD_RADIUS - 1.4, WORLD_RADIUS + 0.1, 64]} />
        <meshStandardMaterial color="#E9DCC4" roughness={0.74} />
      </mesh>

      {/* Glossy Stone-Paved Central Courtyard (radius 21m) */}
      <mesh position={[0, 0.02, 0]} receiveShadow>
        <cylinderGeometry args={[21, 21.5, 0.06, 48]} />
        <meshStandardMaterial
          color={isNight ? "#241C42" : "#35303E"}
          roughness={0.2}
          metalness={0.26}
        />
      </mesh>

      {/* Perimeter Festival Promenade Ring (radius 36..41m) */}
      <mesh position={[0, 0.025, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <ringGeometry args={[36, 41.2, 64]} />
        <meshStandardMaterial
          color={isNight ? "#282144" : "#3E3847"}
          roughness={0.24}
          metalness={0.22}
        />
      </mesh>
      <mesh position={[0, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[38.4, 38.8, 64]} />
        <meshStandardMaterial
          color="#FFB703"
          emissive="#FFB703"
          emissiveIntensity={isNight ? 0.55 : 0.18}
        />
      </mesh>

      {/* 4 Wide Radiating Festival Avenues */}
      {radiatingAvenues.map((av) => (
        <group key={av.id} position={av.midPos} rotation={[0, av.rotY, 0]}>
          <mesh receiveShadow>
            <boxGeometry args={[7.2, 0.05, av.length]} />
            <meshStandardMaterial
              color={isNight ? "#251E42" : "#35303E"}
              roughness={0.18}
              metalness={0.26}
            />
          </mesh>
          {/* Golden center guide strip */}
          <mesh position={[0, 0.035, 0]}>
            <boxGeometry args={[0.35, 0.015, av.length - 4]} />
            <meshStandardMaterial
              color="#FFC845"
              emissive="#FFB703"
              emissiveIntensity={isNight ? 0.6 : 0.2}
            />
          </mesh>
        </group>
      ))}

      {/* Sculpted Blender Architectural Landmarks, Stadium, Fan & Mythic Creatures */}
      <Suspense fallback={null}>
        <IslandSculptedAssets era={era} />
      </Suspense>

      {/* 4 Glowing Interactive Zone Beacons */}
      {WORLD_ZONES.filter((z) => z.seasonId).map((zone) => (
        <ZoneBeacon
          key={zone.id}
          position={zone.position}
          color={zone.color}
          isActive={activeZoneId === zone.id}
          isUnlocked={
            zone.seasonId ? unlockedSeals.includes(zone.seasonId) : false
          }
        />
      ))}

      {/* 4 Clickable 3D Cultural Collectibles */}
      {COLLECTIBLE_PLACEMENTS.map((c) => (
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
