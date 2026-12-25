"use client";

import React, { Suspense, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";

export interface ZodiacMascot3DProps {
  era: "2026" | "2027";
  reducedMotion: boolean;
}

const HORSE_PATH = "/models/mascot-horse-2026.glb";
const GOAT_PATH = "/models/mascot-goat-2027.glb";

useGLTF.preload(HORSE_PATH);
useGLTF.preload(GOAT_PATH);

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

const VORTEX_VERTEX_SHADER = /* glsl */ `
  attribute float aSize;
  attribute vec3 aColor;
  varying vec3 vColor;

  void main() {
    vColor = aColor;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * (280.0 / max(1.0, -mvPos.z));
    gl_Position = projectionMatrix * mvPos;
  }
`;

const VORTEX_FRAGMENT_SHADER = /* glsl */ `
  uniform float uOpacity;
  varying vec3 vColor;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv);
    if (d > 0.5) discard;
    float core = exp(-d * d * 18.0);
    float halo = smoothstep(0.5, 0.0, d) * 0.6;
    gl_FragColor = vec4(vColor * 1.45, (core + halo) * uOpacity);
  }
`;

function LoadedMascotsPair({
  horseGroupRef,
  goatGroupRef,
}: {
  horseGroupRef: React.MutableRefObject<THREE.Group | null>;
  goatGroupRef: React.MutableRefObject<THREE.Group | null>;
}) {
  const { scene: horseScene } = useGLTF(HORSE_PATH);
  const { scene: goatScene } = useGLTF(GOAT_PATH);

  const clonedHorse = useMemo(() => cloneWithShadows(horseScene), [horseScene]);
  const clonedGoat = useMemo(() => cloneWithShadows(goatScene), [goatScene]);

  return (
    <>
      <group ref={horseGroupRef} position={[0, 1.0, 0]}>
        <primitive object={clonedHorse} scale={1.08} />
      </group>
      <group ref={goatGroupRef} position={[0, 1.0, 0]} visible={false}>
        <primitive object={clonedGoat} scale={1.1} />
      </group>
    </>
  );
}

export function ZodiacMascot3D({ era, reducedMotion }: ZodiacMascot3DProps) {
  const horseGroupRef = useRef<THREE.Group | null>(null);
  const goatGroupRef = useRef<THREE.Group | null>(null);
  const auraRingInnerRef = useRef<THREE.Mesh | null>(null);
  const auraRingOuterRef = useRef<THREE.Mesh | null>(null);
  const goatHaloRef = useRef<THREE.Mesh | null>(null);
  const lightRef = useRef<THREE.PointLight | null>(null);

  // Smooth transformation progress: 0 = Thiên Mã 2026, 1 = Linh Dương 2027
  const transitionRef = useRef<number>(era === "2027" ? 1 : 0);

  // Pre-allocated 3D swirling transformation vortex particles (ZERO useFrame allocations)
  const vortexCount = 320;
  const vortex = useMemo(() => {
    const positions = new Float32Array(vortexCount * 3);
    const colors = new Float32Array(vortexCount * 3);
    const sizes = new Float32Array(vortexCount);
    const baseAngles = new Float32Array(vortexCount);
    const baseHeights = new Float32Array(vortexCount);
    const baseRadii = new Float32Array(vortexCount);
    const speeds = new Float32Array(vortexCount);

    let seed = 20262027;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const gold = new THREE.Color("#FFD166");
    const vermilion = new THREE.Color("#FF595E");
    const jade = new THREE.Color("#2EC4B6");

    for (let i = 0; i < vortexCount; i++) {
      const a = rand() * Math.PI * 2;
      const h = rand() * 5.8;
      const r = 1.4 + rand() * 3.2;
      baseAngles[i] = a;
      baseHeights[i] = h;
      baseRadii[i] = r;
      speeds[i] = 1.8 + rand() * 2.4;

      const i3 = i * 3;
      positions[i3] = Math.cos(a) * r;
      positions[i3 + 1] = 1.0 + h;
      positions[i3 + 2] = Math.sin(a) * r;

      const c = i % 3 === 0 ? gold : i % 3 === 1 ? vermilion : jade;
      colors[i3] = c.r;
      colors[i3 + 1] = c.g;
      colors[i3 + 2] = c.b;
      sizes[i] = 1.4 + rand() * 1.9;
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute("aColor", new THREE.BufferAttribute(colors, 3));
    geometry.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));

    const material = new THREE.ShaderMaterial({
      uniforms: {
        uOpacity: { value: 0 },
      },
      vertexShader: VORTEX_VERTEX_SHADER,
      fragmentShader: VORTEX_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    return {
      positions,
      baseAngles,
      baseHeights,
      baseRadii,
      speeds,
      geometry,
      material,
    };
  }, []);

  useEffect(() => {
    return () => {
      vortex.geometry.dispose();
      vortex.material.dispose();
    };
  }, [vortex]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const elapsed = state.clock.getElapsedTime();
    const target = era === "2027" ? 1 : 0;

    // 2.2-second dramatic transformation sequence (instantaneous if reducedMotion)
    const stepRate = reducedMotion ? 4.0 : 1 / 2.2;
    if (transitionRef.current < target) {
      transitionRef.current = Math.min(target, transitionRef.current + dt * stepRate);
    } else if (transitionRef.current > target) {
      transitionRef.current = Math.max(target, transitionRef.current - dt * stepRate);
    }

    const p = transitionRef.current;
    // Vortex peaks at mid-transformation (p = 0.5)
    const vortexIntensity = Math.sin(p * Math.PI);

    // 1. Thiên Mã Bính Ngọ 2026 (0.0 -> 0.52 rises, spins, dissolves into golden vortex)
    const horse = horseGroupRef.current;
    if (horse) {
      const horseLife = THREE.MathUtils.clamp(1 - p / 0.52, 0, 1);
      horse.visible = horseLife > 0.01;
      if (horse.visible) {
        const easeOut = 1 - horseLife;
        const gentleBob = reducedMotion ? 0 : Math.sin(elapsed * 2.1) * 0.09;
        horse.position.y = 1.0 + gentleBob + easeOut * 2.8;
        horse.rotation.y =
          (reducedMotion ? 0 : Math.sin(elapsed * 0.55) * 0.12) +
          easeOut * easeOut * Math.PI * 3.5;
        const s = 0.05 + horseLife * 0.95;
        horse.scale.setScalar(s);
      }
    }

    // 2. Linh Dương Đinh Mùi 2027 (0.45 -> 1.0 descends regally with celestial halo)
    const goat = goatGroupRef.current;
    if (goat) {
      const goatLife = THREE.MathUtils.clamp((p - 0.45) / 0.55, 0, 1);
      goat.visible = goatLife > 0.01;
      if (goat.visible) {
        const smooth = goatLife * goatLife * (3 - 2 * goatLife);
        const sereneBob = reducedMotion ? 0 : Math.sin(elapsed * 1.65) * 0.07;
        goat.position.y = 1.0 + sereneBob + (1 - smooth) * 3.2;
        goat.rotation.y =
          (reducedMotion ? 0 : Math.sin(elapsed * 0.45) * 0.1) +
          (1 - smooth) * Math.PI * 2.2;
        const s = 0.08 + smooth * 0.92;
        goat.scale.setScalar(s);
      }
    }

    // 3. Rotating Aura Rings beneath the Dais + Celestial Jade-Gold Halo for Linh Dương 2027
    if (auraRingInnerRef.current && !reducedMotion) {
      auraRingInnerRef.current.rotation.z = elapsed * (0.45 + vortexIntensity * 2.5);
    }
    if (auraRingOuterRef.current && !reducedMotion) {
      auraRingOuterRef.current.rotation.z = -elapsed * (0.3 + vortexIntensity * 1.8);
    }
    if (goatHaloRef.current) {
      const haloStrength = THREE.MathUtils.clamp((p - 0.65) / 0.35, 0, 1);
      goatHaloRef.current.visible = haloStrength > 0.02;
      if (goatHaloRef.current.visible) {
        goatHaloRef.current.scale.setScalar(0.6 + haloStrength * 0.45);
        goatHaloRef.current.rotation.z = elapsed * 0.45;
      }
    }

    // 4. Swirling Golden-Vermilion Transformation Particle Vortex
    vortex.material.uniforms.uOpacity.value = vortexIntensity * 0.95;
    if (vortexIntensity > 0.01) {
      const pos = vortex.positions;
      for (let i = 0; i < vortexCount; i++) {
        const angle =
          vortex.baseAngles[i] + elapsed * vortex.speeds[i] * (1.2 + vortexIntensity * 2.4);
        const radius =
          vortex.baseRadii[i] * (0.45 + (1 - vortexIntensity) * 0.85);
        const y =
          1.0 +
          ((vortex.baseHeights[i] + elapsed * 2.2) % 6.2);
        const i3 = i * 3;
        pos[i3] = Math.cos(angle) * radius;
        pos[i3 + 1] = y;
        pos[i3 + 2] = Math.sin(angle) * radius;
      }
      (vortex.geometry.attributes.position as THREE.BufferAttribute).needsUpdate =
        true;
    }

    // 5. Dynamic Pedestal Glow Light
    if (lightRef.current) {
      lightRef.current.intensity = 45 + vortexIntensity * 110 + p * 25;
      lightRef.current.color.set(p > 0.55 ? "#5CE1E6" : "#FFD166");
    }
  });

  return (
    <group position={[0, 0, 0]}>
      {/* Central Sculpted Bronze & Gold Celestial Mascot Dais (Y = 0..1.0m) */}
      <mesh position={[0, 0.32, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[3.4, 4.1, 0.64, 36]} />
        <meshStandardMaterial
          color="#9E6B24"
          metalness={0.76}
          roughness={0.28}
        />
      </mesh>
      <mesh position={[0, 0.82, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[2.75, 3.1, 0.36, 36]} />
        <meshStandardMaterial
          color="#D4A036"
          metalness={0.82}
          roughness={0.24}
        />
      </mesh>

      {/* Dual Counter-Rotating Luminous Golden Aura Rings */}
      <mesh
        ref={auraRingInnerRef}
        position={[0, 1.03, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
      >
        <ringGeometry args={[2.85, 3.15, 40]} />
        <meshBasicMaterial
          color={era === "2027" ? "#2EC4B6" : "#FFD166"}
          transparent
          opacity={0.78}
          side={THREE.DoubleSide}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>
      <mesh
        ref={auraRingOuterRef}
        position={[0, 0.68, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
      >
        <ringGeometry args={[4.2, 4.52, 48]} />
        <meshBasicMaterial
          color="#FFB703"
          transparent
          opacity={0.55}
          side={THREE.DoubleSide}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>

      {/* Celestial Jade-and-Gold Halo behind Linh Dương Đinh Mùi 2027 */}
      <mesh
        ref={goatHaloRef}
        position={[0, 4.4, -0.75]}
        visible={false}
      >
        <torusGeometry args={[2.25, 0.08, 12, 48]} />
        <meshStandardMaterial
          color="#FFD166"
          emissive="#2EC4B6"
          emissiveIntensity={1.6}
          metalness={0.8}
          roughness={0.2}
        />
      </mesh>

      {/* Swirling 3D Transformation Particle Vortex */}
      <points
        geometry={vortex.geometry}
        material={vortex.material}
        frustumCulled={false}
      />

      {/* Warm Uplight Illuminating the Zodiac Mascot */}
      <pointLight
        ref={lightRef}
        position={[0, 4.8, 3.2]}
        color="#FFD166"
        intensity={48}
        distance={24}
        decay={2}
      />

      {/* Sculpted Blender Mascot Models */}
      <Suspense fallback={null}>
        <LoadedMascotsPair
          horseGroupRef={horseGroupRef}
          goatGroupRef={goatGroupRef}
        />
      </Suspense>
    </group>
  );
}
