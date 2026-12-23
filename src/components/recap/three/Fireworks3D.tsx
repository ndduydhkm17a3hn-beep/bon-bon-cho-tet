"use client";

import React, { useCallback, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";

export interface Fireworks3DProps {
  active: boolean;
  centerPosition: [number, number, number];
  burstRequest: { id: number; x: number; y: number } | null;
  isMobile: boolean;
  reducedMotion: boolean;
}

const FIREWORK_PALETTE = [
  new THREE.Color("#FFD166"), // Imperial Gold
  new THREE.Color("#FF4D5A"), // Festive Vermilion
  new THREE.Color("#FF8C42"), // Warm Amber
  new THREE.Color("#2EC4B6"), // Jade Turquoise
  new THREE.Color("#C77DFF"), // Festival Violet
  new THREE.Color("#FFF3B0"), // Champagne Spark
];

const FIREWORK_VERTEX_SHADER = /* glsl */ `
  attribute float aSize;
  attribute float aAlpha;
  attribute vec3 aColor;

  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vColor = aColor;
    vAlpha = aAlpha;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * (580.0 / max(1.0, -mvPosition.z));
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const FIREWORK_FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float dist = length(uv);
    if (dist > 0.5) discard;

    // Dazzling hot white-gold core with lush additive bloom halo
    float core = exp(-dist * dist * 16.0);
    float halo = smoothstep(0.5, 0.0, dist) * 0.72;
    float intensity = (core + halo) * vAlpha;
    vec3 finalCol = mix(vColor * 1.65, vec3(1.0, 0.98, 0.9), core * 0.42);

    gl_FragColor = vec4(finalCol, intensity);
  }
`;

export function Fireworks3D({
  active,
  centerPosition,
  burstRequest,
  isMobile,
  reducedMotion,
}: Fireworks3DProps) {
  const poolSize = isMobile ? 960 : 2200;
  const lanternCount = isMobile ? 16 : 34;

  const pointsRef = useRef<THREE.Points | null>(null);
  const lanternsRef = useRef<THREE.InstancedMesh | null>(null);
  const centerPositionRef = useRef(centerPosition);
  centerPositionRef.current = centerPosition;

  // Pre-allocated typed particle buffers (ZERO GC churn in useFrame)
  const sim = useMemo(() => {
    return {
      positions: new Float32Array(poolSize * 3),
      velocities: new Float32Array(poolSize * 3),
      colors: new Float32Array(poolSize * 3),
      ages: new Float32Array(poolSize),
      lifetimes: new Float32Array(poolSize),
      sizes: new Float32Array(poolSize),
      alphas: new Float32Array(poolSize),
      cursor: 0,
      cooldown: 0.15,
      burstCounter: 0,
      lastRequestId: -1,
    };
  }, [poolSize]);

  // Rising 3D Sky Lanterns (Đèn trời) deterministic seeds
  const lanternSeeds = useMemo(() => {
    const x = new Float32Array(lanternCount);
    const y = new Float32Array(lanternCount);
    const z = new Float32Array(lanternCount);
    const speed = new Float32Array(lanternCount);
    const phase = new Float32Array(lanternCount);
    const scale = new Float32Array(lanternCount);

    let seed = 20270206;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    for (let i = 0; i < lanternCount; i++) {
      const angle = rand() * Math.PI * 2;
      const dist = 7 + rand() * 26;
      x[i] = Math.cos(angle) * dist;
      y[i] = 1.5 + rand() * 26;
      z[i] = -6 - Math.abs(Math.sin(angle)) * dist;
      speed[i] = 0.65 + rand() * 0.9;
      phase[i] = rand() * Math.PI * 2;
      scale[i] = 0.72 + rand() * 0.55;
    }

    return { x, y, z, speed, phase, scale, dummy: new THREE.Object3D() };
  }, [lanternCount]);

  // Build Points BufferGeometry & ShaderMaterial once
  const { pointsGeometry, pointsMaterial } = useMemo(() => {
    const geom = new THREE.BufferGeometry();
    // Initialize all particles inactive
    sim.lifetimes.fill(0);
    sim.alphas.fill(0);

    geom.setAttribute(
      "position",
      new THREE.BufferAttribute(sim.positions, 3)
    );
    geom.setAttribute(
      "aColor",
      new THREE.BufferAttribute(sim.colors, 3)
    );
    geom.setAttribute(
      "aSize",
      new THREE.BufferAttribute(sim.sizes, 1)
    );
    geom.setAttribute(
      "aAlpha",
      new THREE.BufferAttribute(sim.alphas, 1)
    );

    const mat = new THREE.ShaderMaterial({
      vertexShader: FIREWORK_VERTEX_SHADER,
      fragmentShader: FIREWORK_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    return { pointsGeometry: geom, pointsMaterial: mat };
  }, [sim]);

  // Rising Sky Lantern tapered paper geometry & warm glowing material
  const { lanternGeometry, lanternMaterial } = useMemo(() => {
    const geom = new THREE.CylinderGeometry(0.42, 0.24, 0.78, 10, 1, false);
    const mat = new THREE.MeshStandardMaterial({
      color: "#FF9F1C",
      emissive: "#FF8C42",
      emissiveIntensity: 1.85,
      roughness: 0.45,
      transparent: true,
      opacity: 0.92,
    });
    return { lanternGeometry: geom, lanternMaterial: mat };
  }, []);

  // Strict GPU resource disposal on unmount
  useEffect(() => {
    return () => {
      pointsGeometry.dispose();
      pointsMaterial.dispose();
      lanternGeometry.dispose();
      lanternMaterial.dispose();
    };
  }, [pointsGeometry, pointsMaterial, lanternGeometry, lanternMaterial]);

  const spawnBurst = useCallback(
    (
      originX: number,
      originY: number,
      originZ: number,
      styleIndex: number
    ) => {
      const particlesPerBurst = isMobile ? 90 : 155;
      const primary = FIREWORK_PALETTE[styleIndex % FIREWORK_PALETTE.length];
      const secondary =
        FIREWORK_PALETTE[(styleIndex + 2) % FIREWORK_PALETTE.length];
      const style = styleIndex % 3; // 0: Chrysanthemum, 1: Golden Willow, 2: Double Peony

      for (let i = 0; i < particlesPerBurst; i++) {
        const idx = sim.cursor;
        sim.cursor = (sim.cursor + 1) % poolSize;

        // Fibonacci-like spherical distribution with organic jitter
        const u = Math.random();
        const v = Math.random();
        const theta = u * Math.PI * 2;
        const phi = Math.acos(2 * v - 1);

        let speed = 6.5 + Math.random() * 6.0;
        let col = primary;
        let life = 1.75 + Math.random() * 1.0;
        let size = 1.9 + Math.random() * 1.5;

        if (style === 1) {
          // Lush golden willow cascade
          col = i % 3 === 0 ? FIREWORK_PALETTE[5] : FIREWORK_PALETTE[0];
          speed = 5.4 + Math.random() * 5.2;
          life = 2.25 + Math.random() * 1.15;
          size = 2.1 + Math.random() * 1.45;
        } else if (style === 2) {
          // Double ring peony (inner ring + wide outer shell)
          const isInner = i < particlesPerBurst * 0.35;
          speed = isInner ? 4.4 + Math.random() * 1.8 : 9.2 + Math.random() * 3.3;
          col = isInner ? secondary : primary;
          life = isInner ? 1.45 + Math.random() * 0.55 : 1.95 + Math.random() * 0.75;
        }

        const sinPhi = Math.sin(phi);
        const vx = sinPhi * Math.cos(theta) * speed;
        const vy = Math.cos(phi) * speed;
        const vz = sinPhi * Math.sin(theta) * speed;

        const i3 = idx * 3;
        sim.positions[i3] = originX;
        sim.positions[i3 + 1] = originY;
        sim.positions[i3 + 2] = originZ;

        sim.velocities[i3] = vx;
        sim.velocities[i3 + 1] = vy;
        sim.velocities[i3 + 2] = vz;

        sim.colors[i3] = col.r;
        sim.colors[i3 + 1] = col.g;
        sim.colors[i3 + 2] = col.b;

        sim.ages[idx] = 0;
        sim.lifetimes[idx] = life;
        sim.sizes[idx] = size;
        sim.alphas[idx] = 1;
      }
    },
    [isMobile, poolSize, sim]
  );

  // Immediate interactive burst when user clicks the 2027 night sky
  useEffect(() => {
    if (!active || !burstRequest) return;
    if (burstRequest.id === sim.lastRequestId) return;
    sim.lastRequestId = burstRequest.id;

    const [cx, cy, cz] = centerPositionRef.current;
    const ndcX = THREE.MathUtils.clamp(burstRequest.x, -1, 1);
    const ndcY = THREE.MathUtils.clamp(burstRequest.y, -1, 1);

    const bx = cx + ndcX * 15;
    const by = cy + 12.5 + ndcY * 5.5;
    const bz = cz - 14 - Math.abs(ndcX) * 5;

    sim.burstCounter += 1;
    spawnBurst(bx, by, bz, sim.burstCounter);
  }, [active, burstRequest, sim, spawnBurst]);

  // Trigger dramatic opening celebratory volley right in front of the Era 2027 camera
  useEffect(() => {
    if (!active) return;
    const [cx, cy, cz] = centerPositionRef.current;
    spawnBurst(cx - 8, cy + 12, cz - 12, 0);
    spawnBurst(cx + 8, cy + 14, cz - 16, 1);
    spawnBurst(cx, cy + 16, cz - 20, 2);
    spawnBurst(cx - 3.5, cy + 10, cz - 10, 3);
    sim.cooldown = reducedMotion ? 1.35 : 0.48;
  }, [active, reducedMotion, sim, spawnBurst]);

  useFrame((state, delta) => {
    if (!active) return;
    const dt = Math.min(delta, 0.05);
    const elapsed = state.clock.getElapsedTime();
    const [cx, cy, cz] = centerPosition;

    // Frequent ambient firework launches centered cleanly in front of the Era 2027 plaza camera
    sim.cooldown -= dt;
    if (sim.cooldown <= 0) {
      sim.burstCounter += 1;
      const spreadX = (Math.random() - 0.5) * 28;
      const heightY = 7 + Math.random() * 12; // cy + 7..19
      const depthZ = -8 - Math.random() * 18; // cz - 8..-26
      spawnBurst(cx + spreadX, cy + heightY, cz + depthZ, sim.burstCounter);
      sim.cooldown = reducedMotion
        ? 1.45 + Math.random() * 0.65
        : isMobile
        ? 0.68 + Math.random() * 0.36
        : 0.45 + Math.random() * 0.3;
    }

    // Integrate firework particles (gravity + air drag + twinkle fade)
    const drag = Math.pow(0.955, dt * 60);
    const gravity = 3.9;

    for (let i = 0; i < poolSize; i++) {
      const life = sim.lifetimes[i];
      if (life <= 0) continue;

      const age = sim.ages[i] + dt;
      sim.ages[i] = age;

      if (age >= life) {
        sim.lifetimes[i] = 0;
        sim.alphas[i] = 0;
        continue;
      }

      const i3 = i * 3;
      sim.velocities[i3] *= drag;
      sim.velocities[i3 + 1] = sim.velocities[i3 + 1] * drag - gravity * dt;
      sim.velocities[i3 + 2] *= drag;

      sim.positions[i3] += sim.velocities[i3] * dt;
      sim.positions[i3 + 1] += sim.velocities[i3 + 1] * dt;
      sim.positions[i3 + 2] += sim.velocities[i3 + 2] * dt;

      const progress = age / life;
      const twinkle =
        progress > 0.55 ? 0.72 + 0.28 * Math.sin(elapsed * 26 + i * 3.1) : 1;
      sim.alphas[i] = Math.max(0, (1 - progress * progress) * twinkle);
    }

    const posAttr = pointsGeometry.getAttribute(
      "position"
    ) as THREE.BufferAttribute;
    const colAttr = pointsGeometry.getAttribute(
      "aColor"
    ) as THREE.BufferAttribute;
    const sizeAttr = pointsGeometry.getAttribute(
      "aSize"
    ) as THREE.BufferAttribute;
    const alphaAttr = pointsGeometry.getAttribute(
      "aAlpha"
    ) as THREE.BufferAttribute;

    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
    sizeAttr.needsUpdate = true;
    alphaAttr.needsUpdate = true;

    // Update rising 3D Glowing Sky Lanterns (Đèn trời)
    const lMesh = lanternsRef.current;
    if (lMesh) {
      const riseFactor = reducedMotion ? 0.15 : 1;
      for (let i = 0; i < lanternCount; i++) {
        lanternSeeds.y[i] += dt * lanternSeeds.speed[i] * riseFactor;
        if (lanternSeeds.y[i] > 32) {
          lanternSeeds.y[i] = 1.2;
        }
        const ph = lanternSeeds.phase[i];
        const swayX = Math.sin(elapsed * 0.65 + ph) * 0.9;
        const swayZ = Math.cos(elapsed * 0.55 + ph) * 0.7;
        const sc = lanternSeeds.scale[i];

        lanternSeeds.dummy.position.set(
          cx + lanternSeeds.x[i] + swayX,
          cy + lanternSeeds.y[i],
          cz + lanternSeeds.z[i] + swayZ
        );
        lanternSeeds.dummy.rotation.set(
          Math.sin(elapsed * 0.8 + ph) * 0.08,
          elapsed * 0.2 + ph,
          Math.cos(elapsed * 0.7 + ph) * 0.08
        );
        lanternSeeds.dummy.scale.set(sc, sc, sc);
        lanternSeeds.dummy.updateMatrix();
        lMesh.setMatrixAt(i, lanternSeeds.dummy.matrix);
      }
      lMesh.instanceMatrix.needsUpdate = true;
    }
  });

  if (!active) {
    return null;
  }

  return (
    <group>
      {/* 3D Additive Glowing Particle Fireworks */}
      <points
        ref={pointsRef}
        geometry={pointsGeometry}
        material={pointsMaterial}
        frustumCulled={false}
      />

      {/* Rising 3D Glowing Sky Lanterns (Đèn trời Đinh Mùi 2027) */}
      <instancedMesh
        ref={lanternsRef}
        args={[lanternGeometry, lanternMaterial, lanternCount]}
        frustumCulled={false}
      />
    </group>
  );
}
