"use client";

import React, { Component, Suspense, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { MeshReflectorMaterial } from "@react-three/drei";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import type { Moment } from "@/types/recap";
import { FloatingLanterns3D } from "@/components/lantern-lake/FloatingLanterns3D";
import {
  LanternPhotoRibbon,
  PHOTO_START_Z,
  getRibbonEndZ,
} from "@/components/lantern-lake/LanternPhotoRibbon";
import { LakeFireworks3D } from "@/components/lantern-lake/LakeFireworks3D";

export interface MirrorLakeSceneProps {
  moments: Moment[];
  entered: boolean;
  era: "2026" | "2027";
  progressRef: React.MutableRefObject<number>;
  wishLaunchId: number;
  burstRequest: { id: number; x: number; y: number } | null;
  onSelectMoment: (moment: Moment) => void;
  onFocusIndexChange?: (index: number) => void;
  onSkyClick?: (ndcX: number, ndcY: number) => void;
}

/* =========================================================================
   35MM CINEMA POST-PROCESSING (EffectComposer + UnrealBloom + Film Grain + Vignette + OutputPass)
   ========================================================================= */

const CINEMA_35MM_SHADER = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uTime: { value: 0 },
    uGrainIntensity: { value: 0.014 },
    uVignetteStrength: { value: 0.36 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uGrainIntensity;
    uniform float uVignetteStrength;
    varying vec2 vUv;

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);
      vec3 col = texel.rgb;

      // Subtle cinema shadow/highlight split-toning (cool indigo shadows, warm tungsten highlights)
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      vec3 coolShadow = vec3(0.95, 0.97, 1.05);
      vec3 warmHighlight = vec3(1.04, 1.0, 0.94);
      col *= mix(coolShadow, warmHighlight, smoothstep(0.08, 0.78, luma));

      // Optical 35mm anamorphic lens vignette
      vec2 centered = (vUv - 0.5) * vec2(1.18, 1.0);
      float dist = length(centered);
      float vignette = smoothstep(0.96, 0.24, dist);
      col *= mix(1.0 - uVignetteStrength, 1.0, vignette);

      // Subtle, silky 35mm film grain (75% lighter — never noisy TV static)
      float grain = hash12(vUv * 1280.0 + fract(uTime * 17.3) * 256.0) - 0.5;
      float shadowWeight = mix(0.95, 0.35, smoothstep(0.0, 0.7, luma));
      col += grain * uGrainIntensity * shadowWeight;

      gl_FragColor = vec4(max(col, 0.0), texel.a);
    }
  `,
};

function CinemaPostProcessing({
  era,
  reducedMotion,
}: {
  era: "2026" | "2027";
  reducedMotion: boolean;
}) {
  const { gl, scene, camera, size } = useThree();
  const eraRef = useRef(era);
  eraRef.current = era;

  // Created once per WebGL context (NEVER torn down on window resize or mobile breakpoint toggle)
  const pipeline = useMemo(() => {
    const dpr = Math.min(gl.getPixelRatio(), 1.5);
    const rtWidth = Math.max(1, Math.floor(size.width * dpr));
    const rtHeight = Math.max(1, Math.floor(size.height * dpr));

    // HalfFloat render target preserves true HDR brightness (> 1.0) for selective optical bloom
    const renderTarget = new THREE.WebGLRenderTarget(rtWidth, rtHeight, {
      type: THREE.HalfFloatType,
      samples: 0,
    });

    const composer = new EffectComposer(gl, renderTarget);
    composer.setPixelRatio(dpr);
    composer.setSize(size.width, size.height);

    const renderPass = new RenderPass(scene, camera);
    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(size.width, size.height),
      0.24, // restrained optical bloom so sky & horizon ring never wash out
      0.45, // tight lens halation radius
      0.94 // high threshold: ONLY white-hot candle cores & firework cores bloom
    );

    const filmPass = new ShaderPass(CINEMA_35MM_SHADER);
    filmPass.uniforms.uGrainIntensity.value = 0.012;
    filmPass.uniforms.uVignetteStrength.value = 0.36;

    const outputPass = new OutputPass();

    composer.addPass(renderPass);
    composer.addPass(bloomPass);
    composer.addPass(filmPass);
    composer.addPass(outputPass);

    return { renderTarget, composer, renderPass, bloomPass, filmPass, outputPass };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl, scene, camera]);

  useEffect(() => {
    const dpr = Math.min(gl.getPixelRatio(), 1.5);
    pipeline.composer.setPixelRatio(dpr);
    pipeline.composer.setSize(size.width, size.height);
    pipeline.bloomPass.setSize(size.width, size.height);
  }, [gl, pipeline, size.width, size.height]);

  useEffect(() => {
    return () => {
      pipeline.bloomPass.dispose();
      pipeline.filmPass.dispose();
      pipeline.outputPass.dispose();
      pipeline.composer.dispose();
      pipeline.renderTarget.dispose();
    };
  }, [pipeline]);

  // Priority 1 takes over final canvas render AFTER MeshReflectorMaterial (priority 0) updates reflections
  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const targetStrength = eraRef.current === "2027" ? 0.34 : 0.24;
    pipeline.bloomPass.strength = THREE.MathUtils.lerp(
      pipeline.bloomPass.strength,
      targetStrength,
      1 - Math.exp(-3.5 * dt)
    );
    if (!reducedMotion) {
      pipeline.filmPass.uniforms.uTime.value = state.clock.getElapsedTime();
    }
    pipeline.composer.render();
  }, 1);

  return null;
}

/* =========================================================================
   NOCTURNAL FILM SKYDOME & MULTI-OCTAVE CAPILLARY WATER NORMAL MAP
   ========================================================================= */

const NIGHT_SKY_VERTEX = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const NIGHT_SKY_FRAGMENT = /* glsl */ `
  uniform float uEraMix;
  varying vec3 vDir;

  void main() {
    vec3 dir = normalize(vDir);
    float h = max(dir.y, 0.0);

    // True rich midnight obsidian-indigo night sky (#04050C -> #0B0A18 -> #160D1C)
    vec3 zenith26  = vec3(0.016, 0.020, 0.047);
    vec3 mid26     = vec3(0.043, 0.039, 0.094);
    vec3 horizon26 = vec3(0.086, 0.051, 0.110);

    vec3 zenith27  = vec3(0.018, 0.022, 0.058);
    vec3 mid27     = vec3(0.055, 0.040, 0.112);
    vec3 horizon27 = vec3(0.112, 0.055, 0.122);

    vec3 zenith  = mix(zenith26, zenith27, uEraMix);
    vec3 mid     = mix(mid26, mid27, uEraMix);
    vec3 horizon = mix(horizon26, horizon27, uEraMix);

    vec3 col = mix(horizon, mid, smoothstep(0.0, 0.22, h));
    col = mix(col, zenith, smoothstep(0.18, 0.72, h));

    // Barely-there cool-amber horizon depth (zero washed-out beige haze)
    float horizonDepth = pow(max(dot(dir, normalize(vec3(0.0, 0.05, -1.0))), 0.0), 10.0);
    col += vec3(0.055, 0.038, 0.058) * horizonDepth * (0.45 + 0.25 * uEraMix);

    gl_FragColor = vec4(col, 1.0);
  }
`;

/** Generates a seamless 512x512 multi-octave capillary wave + gentle swell normal map */
function createWaterRippleNormalMap(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const img = ctx.createImageData(size, size);
  const data = img.data;
  const twoPi = Math.PI * 2;

  for (let y = 0; y < size; y++) {
    const v = (y / size) * twoPi;
    for (let x = 0; x < size; x++) {
      const u = (x / size) * twoPi;

      // 5 seamless harmonic octaves: gentle lake swells + crisp high-frequency capillary ripples
      const dx =
        Math.cos(u * 2 + v * 1) * 0.34 +
        Math.cos(u * 5 - v * 3) * 0.24 +
        Math.cos(u * 11 + v * 7) * 0.17 +
        Math.sin(u * 19 - v * 13) * 0.11 +
        Math.cos(u * 31 + v * 23) * 0.07;

      const dy =
        Math.sin(v * 3 - u * 1) * 0.38 +
        Math.sin(v * 7 + u * 4) * 0.26 +
        Math.cos(v * 13 - u * 9) * 0.18 +
        Math.sin(v * 23 + u * 17) * 0.11 +
        Math.cos(v * 37 - u * 29) * 0.07;

      const idx = (y * size + x) * 4;
      data[idx] = Math.max(0, Math.min(255, Math.round((dx * 0.32 + 0.5) * 255)));
      data[idx + 1] = Math.max(
        0,
        Math.min(255, Math.round((dy * 0.32 + 0.5) * 255))
      );
      data[idx + 2] = 242;
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(28, 28);
  return tex;
}

/* =========================================================================
   VOLUMETRIC-STYLE DRIFTING LAKE MIST (Y = 0.25..1.8m)
   ========================================================================= */

const LAKE_MIST_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const LAKE_MIST_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uOpacity;
  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = p * 2.04 + vec2(1.7, 9.2);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 uv = vUv;
    float edgeFade =
      smoothstep(0.0, 0.28, uv.x) *
      smoothstep(1.0, 0.72, uv.x) *
      smoothstep(0.0, 0.25, uv.y) *
      smoothstep(1.0, 0.75, uv.y);

    vec2 p1 = uv * vec2(4.2, 5.5) + vec2(uTime * 0.018, -uTime * 0.012);
    vec2 p2 = uv * vec2(7.0, 8.0) - vec2(uTime * 0.014, uTime * 0.009);
    float wisp = fbm(p1) * 0.65 + fbm(p2) * 0.35;
    float alpha = smoothstep(0.38, 0.84, wisp) * edgeFade * uOpacity;

    // Subtle cool-slate / warm-amber nocturnal lake mist
    vec3 mistCol = mix(vec3(0.14, 0.16, 0.22), vec3(0.32, 0.24, 0.20), wisp);
    gl_FragColor = vec4(mistCol, alpha);
  }
`;

function DriftingLakeMist({ reducedMotion }: { reducedMotion: boolean }) {
  const groupRef = useRef<THREE.Group | null>(null);

  const { geom, matLow, matHigh } = useMemo(() => {
    const g = new THREE.PlaneGeometry(150, 150);
    const makeMat = (opacity: number) =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uOpacity: { value: opacity },
        },
        vertexShader: LAKE_MIST_VERTEX,
        fragmentShader: LAKE_MIST_FRAGMENT,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      });

    return {
      geom: g,
      matLow: makeMat(0.035),
      matHigh: makeMat(0.018),
    };
  }, []);

  useEffect(() => {
    return () => {
      geom.dispose();
      matLow.dispose();
      matHigh.dispose();
    };
  }, [geom, matLow, matHigh]);

  useFrame((state) => {
    if (groupRef.current) {
      groupRef.current.position.z = state.camera.position.z - 52;
    }
    if (!reducedMotion) {
      const t = state.clock.getElapsedTime();
      matLow.uniforms.uTime.value = t;
      matHigh.uniforms.uTime.value = t * 0.82 + 12.0;
    }
  });

  return (
    <group ref={groupRef}>
      <mesh
        geometry={geom}
        material={matLow}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0.25, 0]}
        renderOrder={2}
      />
      <mesh
        geometry={geom}
        material={matHigh}
        rotation={[-Math.PI / 2, 0, 0.35]}
        position={[0, 0.55, -8]}
        renderOrder={3}
      />
    </group>
  );
}

/* =========================================================================
   DISTANT SHORELINE TELEPHOTO BOKEH LIGHTS (35mm Cinema Depth-of-Field)
   ========================================================================= */

const BOKEH_VERTEX_SHADER = /* glsl */ `
  attribute float aSize;
  attribute vec3 aColor;
  attribute float aPhase;
  uniform float uTime;

  varying vec3 vColor;
  varying float vFlicker;

  void main() {
    vColor = aColor;
    vFlicker = 0.82 + 0.18 * sin(uTime * 1.4 + aPhase);
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * (340.0 / max(12.0, -mvPosition.z));
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const BOKEH_FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vColor;
  varying float vFlicker;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv);
    if (d > 0.5) discard;

    // Realistic telephoto out-of-focus aperture disc with soft luminous rim
    float disc = smoothstep(0.5, 0.34, d);
    float ring = smoothstep(0.24, 0.41, d) * smoothstep(0.5, 0.4, d) * 0.38;
    float alpha = (disc * 0.55 + ring) * vFlicker * 0.65;

    gl_FragColor = vec4(vColor * 1.35, alpha);
  }
`;

function ShorelineBokehLights({ reducedMotion }: { reducedMotion: boolean }) {
  const pointsRef = useRef<THREE.Points | null>(null);

  const { geometry, material } = useMemo(() => {
    const count = 90;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const phases = new Float32Array(count);

    let s = 19980819;
    const rand = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };

    const amber = new THREE.Color("#FFBA66");
    const tungsten = new THREE.Color("#FFE0A8");
    const crimson = new THREE.Color("#D95350");

    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      const angle = (rand() - 0.5) * Math.PI * 0.92;
      const radius = 92 + rand() * 34;
      positions[i3] = Math.sin(angle) * radius;
      positions[i3 + 1] = 0.65 + Math.pow(rand(), 1.8) * 3.8;
      positions[i3 + 2] = -Math.cos(angle) * radius;

      const c = i % 6 === 0 ? crimson : i % 2 === 0 ? amber : tungsten;
      colors[i3] = c.r;
      colors[i3 + 1] = c.g;
      colors[i3 + 2] = c.b;

      sizes[i] = 3.2 + rand() * 4.6;
      phases[i] = rand() * Math.PI * 2;
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geom.setAttribute("aColor", new THREE.BufferAttribute(colors, 3));
    geom.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
    geom.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1));

    const mat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 } },
      vertexShader: BOKEH_VERTEX_SHADER,
      fragmentShader: BOKEH_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    });

    return { geometry: geom, material: mat };
  }, []);

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  useFrame((state) => {
    if (pointsRef.current) {
      pointsRef.current.position.set(
        state.camera.position.x,
        0,
        state.camera.position.z
      );
    }
    if (!reducedMotion) {
      material.uniforms.uTime.value = state.clock.getElapsedTime();
    }
  });

  return (
    <points
      ref={pointsRef}
      geometry={geometry}
      material={material}
      frustumCulled={false}
    />
  );
}

/* =========================================================================
   TWINKLING 3D STARFIELD (520 stars, zero per-frame allocations)
   ========================================================================= */

function NightStarfield({ reducedMotion }: { reducedMotion: boolean }) {
  const pointsRef = useRef<THREE.Points | null>(null);

  const { geometry, material } = useMemo(() => {
    const count = 520;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);

    let s = 20270206;
    const rand = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };

    const warm = new THREE.Color("#F7E6C4");
    const cool = new THREE.Color("#C9D9F2");

    for (let i = 0; i < count; i++) {
      const r = 145 + rand() * 80;
      const theta = rand() * Math.PI * 2;
      const phi = rand() * Math.PI * 0.42;
      const i3 = i * 3;
      positions[i3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i3 + 1] = Math.max(6, r * Math.cos(phi));
      positions[i3 + 2] = r * Math.sin(phi) * Math.sin(theta);

      const c = i % 2 === 0 ? warm : cool;
      const dim = 0.45 + rand() * 0.55;
      colors[i3] = c.r * dim;
      colors[i3 + 1] = c.g * dim;
      colors[i3 + 2] = c.b * dim;
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geom.setAttribute("color", new THREE.BufferAttribute(colors, 3));

    const mat = new THREE.PointsMaterial({
      size: 0.58,
      vertexColors: true,
      transparent: true,
      opacity: 0.72,
      sizeAttenuation: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    });

    return { geometry: geom, material: mat };
  }, []);

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  useFrame((state) => {
    if (!pointsRef.current) return;
    pointsRef.current.position.set(
      state.camera.position.x,
      0,
      state.camera.position.z
    );
    if (!reducedMotion) {
      pointsRef.current.rotation.y = state.clock.getElapsedTime() * 0.006;
    }
  });

  return (
    <points
      ref={pointsRef}
      geometry={geometry}
      material={material}
      frustumCulled={false}
    />
  );
}

/* =========================================================================
   ULTRA-SUBTLE ARCHITECTURAL HORIZON MONUMENT (ANTIQUE BRONZE & MIST)
   ========================================================================= */

const SUN_RAY_TICKS = Array.from({ length: 14 }, (_, i) => (i / 14) * Math.PI * 2);

const COLOR_2026_RING = new THREE.Color("#B88944");
const COLOR_2027_RING = new THREE.Color("#D97A42");

function GoldenSunRingMonument({
  z,
  entered,
  era,
  reducedMotion,
}: {
  z: number;
  entered: boolean;
  era: "2026" | "2027";
  reducedMotion: boolean;
}) {
  const outerRingRef = useRef<THREE.Group | null>(null);
  const innerRingRef = useRef<THREE.Mesh | null>(null);
  const ringMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const auraLightRef = useRef<THREE.PointLight | null>(null);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const elapsed = state.clock.getElapsedTime();
    const is2027 = era === "2027";

    if (outerRingRef.current && !reducedMotion) {
      outerRingRef.current.rotation.z += dt * (is2027 ? 0.08 : 0.032);
    }
    if (innerRingRef.current && !reducedMotion) {
      innerRingRef.current.rotation.z -= dt * (is2027 ? 0.1 : 0.04);
    }

    if (ringMatRef.current) {
      // Dim subtly during Opening Curtain (!entered) so the ring never competes with Intro title
      const pulse = !entered
        ? 0.22
        : is2027
        ? 0.85 + Math.sin(elapsed * 2.0) * 0.12
        : 0.45 + Math.sin(elapsed * 1.1) * 0.05;
      ringMatRef.current.emissiveIntensity = THREE.MathUtils.lerp(
        ringMatRef.current.emissiveIntensity,
        pulse,
        1 - Math.exp(-3.5 * dt)
      );
      ringMatRef.current.emissive.lerp(
        is2027 ? COLOR_2027_RING : COLOR_2026_RING,
        1 - Math.exp(-3 * dt)
      );
    }

    if (auraLightRef.current) {
      auraLightRef.current.intensity = !entered ? 6 : is2027 ? 32 : 16;
    }
  });

  return (
    <group position={[0, 0, z]}>
      {/* Dark-Slate Architectural Water Reflection Platform */}
      <mesh position={[0, 0.12, 0]}>
        <cylinderGeometry args={[12.4, 13.6, 0.24, 48]} />
        <meshStandardMaterial
          color="#0C0B12"
          roughness={0.34}
          metalness={0.55}
        />
      </mesh>
      {/* Hairline Antique-Bronze Platform Trim */}
      <mesh position={[0, 0.25, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[11.95, 12.18, 64]} />
        <meshStandardMaterial
          color="#8C6F3E"
          emissive="#A87932"
          emissiveIntensity={0.45}
          metalness={0.86}
          roughness={0.28}
        />
      </mesh>

      {/* Slender Mist-Veiled Antique-Bronze Horizon Ring (radius 9.5m) */}
      <group ref={outerRingRef} position={[0, 9.6, 0]}>
        <mesh>
          <torusGeometry args={[9.5, 0.13, 16, 72]} />
          <meshStandardMaterial
            ref={ringMatRef}
            color="#8C6F3E"
            emissive="#B88944"
            emissiveIntensity={0.55}
            metalness={0.84}
            roughness={0.28}
          />
        </mesh>

        {/* Delicate Inner Bronze Hairline Ring */}
        <mesh ref={innerRingRef}>
          <torusGeometry args={[8.35, 0.05, 12, 64]} />
          <meshStandardMaterial
            color="#7A6136"
            emissive="#9C7134"
            emissiveIntensity={0.42}
            metalness={0.86}
            roughness={0.26}
          />
        </mesh>

        {/* 14 Subtle Warm-Lit Đông Sơn Sunburst Architectural Ticks */}
        {SUN_RAY_TICKS.map((angle, idx) => (
          <mesh
            key={idx}
            position={[Math.cos(angle) * 8.92, Math.sin(angle) * 8.92, 0]}
            rotation={[0, 0, angle]}
          >
            <boxGeometry args={[0.85, 0.055, 0.055]} />
            <meshStandardMaterial
              color="#A88958"
              emissive="#B88944"
              emissiveIntensity={0.5}
              metalness={0.78}
              roughness={0.28}
            />
          </mesh>
        ))}
      </group>

      {/* Subtle Moonlight-Amber Architectural Glow on Lake Surface */}
      <pointLight
        ref={auraLightRef}
        position={[0, 9.2, 4]}
        color={era === "2027" ? "#E89A58" : "#D4A86A"}
        intensity={34}
        distance={50}
        decay={1.8}
      />
    </group>
  );
}

/* =========================================================================
   MIRROR LAKE PLANE & SILKY BOAT-GLIDE CAMERA RIG
   ========================================================================= */

function LakeEnvironmentAndCamera({
  moments,
  entered,
  era,
  progressRef,
  wishLaunchId,
  burstRequest,
  isMobile,
  reducedMotion,
  onSelectMoment,
  onFocusIndexChange,
}: {
  moments: Moment[];
  entered: boolean;
  era: "2026" | "2027";
  progressRef: React.MutableRefObject<number>;
  wishLaunchId: number;
  burstRequest: { id: number; x: number; y: number } | null;
  isMobile: boolean;
  reducedMotion: boolean;
  onSelectMoment: (moment: Moment) => void;
  onFocusIndexChange?: (index: number) => void;
}) {
  const { camera } = useThree();
  const skyMeshRef = useRef<THREE.Mesh | null>(null);
  const lakePlaneRef = useRef<THREE.Mesh | null>(null);
  const initializedRef = useRef(false);

  const endZ = useMemo(() => getRibbonEndZ(moments.length), [moments.length]);

  const normalMap = useMemo(() => createWaterRippleNormalMap(), []);
  const skyGeom = useMemo(() => new THREE.SphereGeometry(280, 28, 20), []);
  const skyMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uEraMix: { value: 0 } },
        vertexShader: NIGHT_SKY_VERTEX,
        fragmentShader: NIGHT_SKY_FRAGMENT,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
      }),
    []
  );
  // Fine capillary ripple relief preserving crisp mirror reflections of photos & fireworks
  const normalScaleVec = useMemo(() => new THREE.Vector2(0.11, 0.11), []);

  useEffect(() => {
    return () => {
      normalMap?.dispose();
      skyGeom.dispose();
      skyMat.dispose();
    };
  }, [normalMap, skyGeom, skyMat]);

  // Pre-allocated scratch vectors for silky Boat-Glide Camera Rig (ZERO allocations in useFrame)
  const scratch = useMemo(
    () => ({
      desiredPos: new THREE.Vector3(),
      desiredLook: new THREE.Vector3(),
      currentLook: new THREE.Vector3(),
      eraMix: 0,
    }),
    []
  );

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const elapsed = state.clock.getElapsedTime();
    const pointerX = reducedMotion ? 0 : state.pointer.x;
    const pointerY = reducedMotion ? 0 : state.pointer.y;

    // Smooth era sky blend
    scratch.eraMix = THREE.MathUtils.lerp(
      scratch.eraMix,
      era === "2027" ? 1 : 0,
      1 - Math.exp(-2.8 * dt)
    );
    skyMat.uniforms.uEraMix.value = scratch.eraMix;

    // Slow organic dual-axis capillary wave drift on Mirror Lake normal map
    if (normalMap && !reducedMotion) {
      normalMap.offset.x = elapsed * 0.016;
      normalMap.offset.y = elapsed * 0.024 + Math.sin(elapsed * 0.15) * 0.04;
    }

    if (!entered) {
      // Uncluttered serene view over Mirror Lake & floating lanterns; shift look slightly down/sideways
      // so the distant ring & bokeh orbs never sit directly behind the centered Intro heading
      const breatheY = reducedMotion ? 0 : Math.sin(elapsed * 0.5) * 0.09;
      const swayX = reducedMotion ? 0 : Math.sin(elapsed * 0.22) * 0.45;
      scratch.desiredPos.set(
        swayX + pointerX * 0.7,
        2.35 + breatheY + pointerY * 0.2,
        10.0
      );
      scratch.desiredLook.set(-2.2 + pointerX * 1.1, 1.15 + pointerY * 0.3, -36.0);
    } else if (era === "2027") {
      const swayX = reducedMotion ? 0 : Math.sin(elapsed * 0.16) * 0.9;
      scratch.desiredPos.set(
        swayX + pointerX * 0.9,
        3.2 + pointerY * 0.35,
        endZ + 26.5
      );
      scratch.desiredLook.set(
        pointerX * 1.5,
        9.4 + pointerY * 0.85,
        endZ - 12.0
      );
    } else {
      const p = Math.max(0, Math.min(1, progressRef.current));
      const startCamZ = PHOTO_START_Z + 11.5;
      const endCamZ = endZ + 22.0;
      const camZ = startCamZ + (endCamZ - startCamZ) * p;
      const focusPhotoZ = camZ - 11.5;
      const gentleSwayX = Math.sin(camZ * 0.025) * 0.35;
      const breatheY = reducedMotion ? 0 : Math.sin(elapsed * 0.75) * 0.05;

      const monumentApproach = THREE.MathUtils.smoothstep(p, 0.86, 0.98);

      scratch.desiredPos.set(
        gentleSwayX + pointerX * 0.8,
        2.55 + breatheY + monumentApproach * 0.5 + pointerY * 0.24,
        camZ
      );

      // Frame the focused photo cleanly 11.5m ahead (looking slightly past at focusPhotoZ - 1.5)
      scratch.desiredLook.set(
        gentleSwayX * 0.35 + pointerX * 1.15,
        2.4 + monumentApproach * 4.4 + pointerY * 0.38,
        focusPhotoZ - 1.5 - monumentApproach * 10.0
      );
    }

    if (!initializedRef.current) {
      camera.position.copy(scratch.desiredPos);
      scratch.currentLook.copy(scratch.desiredLook);
      camera.lookAt(scratch.currentLook);
      initializedRef.current = true;
    } else {
      const damping = reducedMotion ? 8.0 : 4.0;
      const alpha = 1 - Math.exp(-damping * dt);
      camera.position.lerp(scratch.desiredPos, alpha);
      scratch.currentLook.lerp(scratch.desiredLook, alpha);
      camera.lookAt(scratch.currentLook);
    }

    if (skyMeshRef.current) {
      skyMeshRef.current.position.copy(camera.position);
    }
    if (lakePlaneRef.current) {
      lakePlaneRef.current.position.z = camera.position.z - 55;
    }
  });

  return (
    <>
      <fogExp2 attach="fog" args={["#05060E", 0.0085]} />

      {/* Nocturnal 35mm Film SkyDome */}
      <mesh
        ref={skyMeshRef}
        geometry={skyGeom}
        material={skyMat}
        frustumCulled={false}
        renderOrder={-10}
      />

      {/* Twinkling 3D Starfield & Distant Shoreline Telephoto Bokeh Lights */}
      <NightStarfield reducedMotion={reducedMotion} />
      <ShorelineBokehLights reducedMotion={reducedMotion} />

      {/* Restrained Nocturnal Gallery Lighting (cool moonlight fill + warm tungsten key) */}
      <ambientLight intensity={0.28} color="#DCE4F5" />
      <directionalLight
        position={[12, 22, 16]}
        intensity={1.15}
        color="#FFE2BA"
      />
      <directionalLight
        position={[-16, 14, -22]}
        intensity={0.45}
        color="#8CA8D8"
      />

      {/* THE HERO MIRROR LAKE — Crisp Planar Water Reflections of Photos & Fireworks */}
      <mesh
        ref={lakePlaneRef}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0, -55]}
      >
        <planeGeometry args={[260, 260]} />
        <MeshReflectorMaterial
          blur={[180, 60]}
          resolution={320}
          mixBlur={1.1}
          mixStrength={2.2}
          roughness={0.14}
          depthScale={0.55}
          minDepthThreshold={0.4}
          maxDepthThreshold={1.45}
          color="#121422"
          metalness={0.45}
          mirror={0.88}
          normalMap={normalMap ?? undefined}
          normalScale={normalScaleVec}
        />
      </mesh>

      {/* Low-Lying Volumetric-Style Drifting Lake Mist */}
      <DriftingLakeMist reducedMotion={reducedMotion} />

      {/* Photorealistic Paper Water Lanterns, Parchment Sky Lanterns & Hero Wish Lantern */}
      <FloatingLanterns3D
        era={era}
        isMobile={isMobile}
        reducedMotion={reducedMotion}
        wishLaunchId={wishLaunchId}
      />

      {/* Museum-Grade Nocturnal Floating Photograph Exhibition (hidden during Opening Curtain) */}
      <LanternPhotoRibbon
        moments={moments}
        progressRef={progressRef}
        visible={entered}
        onSelectMoment={onSelectMoment}
        onFocusIndexChange={onFocusIndexChange}
      />

      {/* Mist-Veiled Antique-Bronze Horizon Monument */}
      <GoldenSunRingMonument
        z={endZ}
        entered={entered}
        era={era}
        reducedMotion={reducedMotion}
      />

      {/* Photorealistic 3D Fireworks with Rising Rocket Trails & Water-Flash PointLights */}
      <LakeFireworks3D
        active={era === "2027"}
        centerZ={endZ}
        burstRequest={burstRequest}
        isMobile={isMobile}
        reducedMotion={reducedMotion}
      />

      {/* 35mm Cinema Post-Processing Pipeline (UnrealBloom + Film Grain + Optical Vignette) */}
      <CinemaPostProcessing
        era={era}
        reducedMotion={reducedMotion}
      />
    </>
  );
}

/* =========================================================================
   WEBGL ERROR BOUNDARY & FALLBACK
   ========================================================================= */

interface WebGLErrorBoundaryProps {
  children: React.ReactNode;
}

interface WebGLErrorBoundaryState {
  hasError: boolean;
}

class WebGLErrorBoundary extends Component<
  WebGLErrorBoundaryProps,
  WebGLErrorBoundaryState
> {
  constructor(props: WebGLErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): WebGLErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch() {
    // Graceful non-WebGL fallback rendered below
  }

  render() {
    if (this.state.hasError) {
      return <MirrorLakeFallback />;
    }
    return this.props.children;
  }
}

function MirrorLakeFallback() {
  return (
    <div className="fixed inset-0 z-0 bg-[radial-gradient(ellipse_at_50%_65%,#1E141C_0%,#0E0C16_48%,#06060C_100%)]">
      <div className="pointer-events-none fixed bottom-20 left-1/2 -translate-x-1/2 rounded-full border border-[#D4A86A]/25 bg-black/55 px-4 py-1.5 text-xs font-medium text-[#FFF8EC]/85 backdrop-blur-md">
        Chế độ nhẹ (trình duyệt chưa bật WebGL) — Chạm Album để xem trọn bộ ảnh kỷ niệm
      </div>
    </div>
  );
}

/* =========================================================================
   MAIN EXPORT: MirrorLakeScene
   ========================================================================= */

// Stable Canvas prop references so viewport resize NEVER remounts WebGL or resets camera/state
const CANVAS_DPR: [number, number] = [1, 1.5];
const CANVAS_GL = {
  antialias: true,
  powerPreference: "high-performance" as const,
  toneMapping: THREE.ACESFilmicToneMapping,
  toneMappingExposure: 1.02,
};
const CANVAS_CAMERA = { fov: 48, near: 0.2, far: 320 };

export function MirrorLakeScene({
  moments,
  entered,
  era,
  progressRef,
  wishLaunchId,
  burstRequest,
  onSelectMoment,
  onFocusIndexChange,
  onSkyClick,
}: MirrorLakeSceneProps) {
  const [isMobile, setIsMobile] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [contextLost, setContextLost] = useState(false);

  useEffect(() => {
    const updateViewport = () => setIsMobile(window.innerWidth < 768);
    updateViewport();
    window.addEventListener("resize", updateViewport, { passive: true });

    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const onMqChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener("change", onMqChange);

    return () => {
      window.removeEventListener("resize", updateViewport);
      mq.removeEventListener("change", onMqChange);
    };
  }, []);

  const handlePointerMissed = (event: MouseEvent) => {
    if (era !== "2027" || !onSkyClick) return;
    if (
      typeof window === "undefined" ||
      window.innerWidth === 0 ||
      window.innerHeight === 0
    ) {
      return;
    }
    const ndcX = (event.clientX / window.innerWidth) * 2 - 1;
    const ndcY = -(event.clientY / window.innerHeight) * 2 + 1;
    onSkyClick(ndcX, ndcY);
  };

  if (contextLost) {
    return <MirrorLakeFallback />;
  }

  return (
    <WebGLErrorBoundary>
      <div className="fixed inset-0 z-0 h-full w-full select-none bg-[#06060C]">
        <Canvas
          dpr={CANVAS_DPR}
          gl={CANVAS_GL}
          camera={CANVAS_CAMERA}
          onPointerMissed={handlePointerMissed}
          onCreated={({ gl }) => {
            const canvas = gl.domElement;
            const handleContextLost = (e: Event) => {
              e.preventDefault();
              setContextLost(true);
            };
            canvas.addEventListener("webglcontextlost", handleContextLost, false);
          }}
        >
          <Suspense fallback={null}>
            <LakeEnvironmentAndCamera
              moments={moments}
              entered={entered}
              era={era}
              progressRef={progressRef}
              wishLaunchId={wishLaunchId}
              burstRequest={burstRequest}
              isMobile={isMobile}
              reducedMotion={reducedMotion}
              onSelectMoment={onSelectMoment}
              onFocusIndexChange={onFocusIndexChange}
            />
          </Suspense>
        </Canvas>
      </div>
    </WebGLErrorBoundary>
  );
}
