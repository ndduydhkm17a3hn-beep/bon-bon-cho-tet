"use client";

import React from "react";
import type { SeasonId } from "@/types/recap";
import { STREET_SIGNS } from "@/data/trends-2026";
import { cn } from "@/lib/utils";

export interface HeritageParallaxProps {
  seasonId: SeasonId;
  enableTrend2026: boolean;
  className?: string;
}

const SIGN_STYLES = [
  "bg-[#FFFBF0] text-[#E63946] border-[#231F20] -rotate-1",
  "bg-[#FFB703] text-[#231F20] border-[#231F20] rotate-1",
  "bg-[#1D4E89] text-[#FFFBF0] border-[#231F20] -rotate-1",
] as const;

function StreetDetailsStrip() {
  return (
    <g opacity="0.92">
      {/* Iconic Vietnamese sidewalk red plastic stools & low table + cà phê phin */}
      <g transform="translate(86, 178)">
        {/* Left red plastic stool (Ghế nhựa đỏ) */}
        <path d="M 0 18 L 4 8 L 20 8 L 24 18 L 20 18 L 18 12 L 6 12 L 4 18 Z" fill="#E63946" stroke="#231F20" strokeWidth="1.5" strokeLinejoin="round" />
        <rect x="2" y="6" width="20" height="3.5" rx="1" fill="#E63946" stroke="#231F20" strokeWidth="1.5" />
        {/* Low sidewalk table */}
        <rect x="30" y="2" width="32" height="3.5" rx="1" fill="#1D4E89" stroke="#231F20" strokeWidth="1.5" />
        <line x1="34" y1="5.5" x2="32" y2="18" stroke="#231F20" strokeWidth="1.8" />
        <line x1="58" y1="5.5" x2="60" y2="18" stroke="#231F20" strokeWidth="1.8" />
        {/* Cà phê phin glass */}
        <rect x="37" y="-5" width="7" height="7" rx="1" fill="#8D5524" stroke="#231F20" strokeWidth="1.2" />
        <rect x="36" y="-7.5" width="9" height="2.5" rx="0.8" fill="#D9D9D9" stroke="#231F20" strokeWidth="1" />
        {/* Miniature Countertop QR Code Stand */}
        <rect x="50" y="-7" width="8" height="9" rx="1" fill="#FFFBF0" stroke="#231F20" strokeWidth="1.2" />
        <rect x="52" y="-5" width="4" height="4" fill="#1D4E89" />
        {/* Right red plastic stool */}
        <path d="M 68 18 L 72 8 L 88 8 L 92 18 L 88 18 L 86 12 L 74 12 L 72 18 Z" fill="#E63946" stroke="#231F20" strokeWidth="1.5" strokeLinejoin="round" />
        <rect x="70" y="6" width="20" height="3.5" rx="1" fill="#E63946" stroke="#231F20" strokeWidth="1.5" />
      </g>

      {/* Right sidewalk potted kumquat & red plastic stool */}
      <g transform="translate(1015, 178)">
        <path d="M 0 18 L 4 8 L 20 8 L 24 18 L 20 18 L 18 12 L 6 12 L 4 18 Z" fill="#E63946" stroke="#231F20" strokeWidth="1.5" strokeLinejoin="round" />
        <rect x="2" y="6" width="20" height="3.5" rx="1" fill="#E63946" stroke="#231F20" strokeWidth="1.5" />
        {/* Potted plant */}
        <path d="M 38 18 L 35 6 L 53 6 L 50 18 Z" fill="#FFFBF0" stroke="#231F20" strokeWidth="1.4" />
        <line x1="36" y1="11" x2="52" y2="11" stroke="#1D4E89" strokeWidth="1.5" />
        <circle cx="44" cy="-3" r="10" fill="#1B998B" stroke="#231F20" strokeWidth="1.4" />
        <circle cx="40" cy="-6" r="2.2" fill="#FF6B2B" />
        <circle cx="48" cy="-2" r="2.2" fill="#FFB703" />
        <circle cx="44" cy="2" r="2.2" fill="#FF6B2B" />
      </g>
    </g>
  );
}

function XuanDoanMonSvg() {
  return (
    <svg
      viewBox="0 0 1200 210"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
      className="h-full w-full"
    >
      {/* Warm spring sun */}
      <circle cx="190" cy="64" r="34" fill="#FFB703" opacity="0.28" />
      {/* Gentle cloud lines */}
      <path d="M 110 52 Q 130 40 154 48 Q 170 42 186 52" stroke="#231F20" strokeWidth="1.4" opacity="0.25" strokeLinecap="round" />
      <path d="M 960 44 Q 985 32 1012 42 Q 1030 36 1052 46" stroke="#231F20" strokeWidth="1.4" opacity="0.25" strokeLinecap="round" />

      {/* Left Traditional Village Đình Roof Silhouette */}
      <g transform="translate(60, 128)" opacity="0.55">
        <path d="M 0 38 Q 22 30 34 10 L 128 10 Q 140 30 162 38 Z" fill="#FF6B2B" fillOpacity="0.28" stroke="#231F20" strokeWidth="1.6" strokeLinejoin="round" />
        <rect x="24" y="38" width="114" height="32" fill="#FFF4DA" stroke="#231F20" strokeWidth="1.5" />
        <line x1="48" y1="38" x2="48" y2="70" stroke="#231F20" strokeWidth="1.4" />
        <line x1="81" y1="38" x2="81" y2="70" stroke="#231F20" strokeWidth="1.4" />
        <line x1="114" y1="38" x2="114" y2="70" stroke="#231F20" strokeWidth="1.4" />
      </g>

      {/* ====== HOÀNG THÀNH THĂNG LONG — ĐOAN MÔN (5 Arches + 2-Tier Golden Pavilion) ====== */}
      <g transform="translate(330, 16)">
        {/* Upper Tier Pavilion Roof (Curved Vietnamese tile eaves) */}
        <path
          d="M 176 42 Q 204 34 222 14 L 318 14 Q 336 34 364 42 Z"
          fill="#C84B31"
          fillOpacity="0.82"
          stroke="#231F20"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        {/* Ridge ornament */}
        <line x1="216" y1="14" x2="324" y2="14" stroke="#231F20" strokeWidth="2.6" strokeLinecap="round" />
        <circle cx="270" cy="9" r="4" fill="#FFB703" stroke="#231F20" strokeWidth="1.5" />
        {/* Upper Golden-Yellow Pavilion Body */}
        <rect x="206" y="42" width="128" height="24" fill="#F4C430" stroke="#231F20" strokeWidth="1.8" />
        <rect x="256" y="47" width="28" height="19" fill="#8B2635" stroke="#231F20" strokeWidth="1.4" />
        <rect x="222" y="48" width="18" height="14" fill="#8B2635" stroke="#231F20" strokeWidth="1.3" />
        <rect x="300" y="48" width="18" height="14" fill="#8B2635" stroke="#231F20" strokeWidth="1.3" />

        {/* Lower Tier Pavilion Roof (Wider sweeping curved eaves) */}
        <path
          d="M 142 88 Q 178 79 200 64 L 340 64 Q 362 79 398 88 Z"
          fill="#C84B31"
          fillOpacity="0.86"
          stroke="#231F20"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        {/* Lower Golden-Yellow Pavilion Facade */}
        <rect x="174" y="88" width="192" height="26" fill="#F4C430" stroke="#231F20" strokeWidth="1.8" />
        {[194, 224, 254, 286, 316, 346].map((x) => (
          <line key={x} x1={x} y1="88" x2={x} y2="114" stroke="#8B2635" strokeWidth="3" />
        ))}
        {/* Golden plaque "ĐOAN MÔN" */}
        <rect x="247" y="94" width="46" height="13" rx="2" fill="#E63946" stroke="#231F20" strokeWidth="1.4" />

        {/* Fortified Stone Citadel Base with Crenellations */}
        <path
          d="M 16 114 L 524 114 L 524 182 L 16 182 Z"
          fill="#E7D8BE"
          stroke="#231F20"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        {/* Parapet merlons */}
        {Array.from({ length: 18 }, (_, i) => (
          <rect
            key={i}
            x={20 + i * 28}
            y="107"
            width="16"
            height="7"
            fill="#E7D8BE"
            stroke="#231F20"
            strokeWidth="1.5"
          />
        ))}
        {/* Horizontal stone courses */}
        <line x1="18" y1="130" x2="522" y2="130" stroke="#231F20" strokeWidth="0.9" opacity="0.3" />
        <line x1="18" y1="150" x2="522" y2="150" stroke="#231F20" strokeWidth="0.9" opacity="0.3" />

        {/* Authentic 5 Arched Gateways (Center tallest, flanked by 2 medium + 2 outer) */}
        {/* Outer left arch */}
        <path d="M 54 182 L 54 150 A 18 18 0 0 1 90 150 L 90 182 Z" fill="#5C534E" stroke="#231F20" strokeWidth="2" />
        {/* Inner left arch */}
        <path d="M 136 182 L 136 144 A 22 22 0 0 1 180 144 L 180 182 Z" fill="#463E3A" stroke="#231F20" strokeWidth="2" />
        {/* Grand Center Arch */}
        <path d="M 240 182 L 240 136 A 30 30 0 0 1 300 136 L 300 182 Z" fill="#322C2A" stroke="#231F20" strokeWidth="2.2" />
        {/* Inner right arch */}
        <path d="M 360 182 L 360 144 A 22 22 0 0 1 404 144 L 404 182 Z" fill="#463E3A" stroke="#231F20" strokeWidth="2" />
        {/* Outer right arch */}
        <path d="M 450 182 L 450 150 A 18 18 0 0 1 486 150 L 486 182 Z" fill="#5C534E" stroke="#231F20" strokeWidth="2" />
      </g>

      {/* Right Blossoming Peach Tree */}
      <g transform="translate(945, 118)" opacity="0.72">
        <path d="M 45 80 C 45 55, 34 38, 16 20 M 45 56 C 58 42, 72 34, 86 22" stroke="#6B4226" strokeWidth="4" strokeLinecap="round" />
        {[
          { x: 18, y: 20 },
          { x: 38, y: 16 },
          { x: 64, y: 24 },
          { x: 84, y: 22 },
          { x: 28, y: 38 },
          { x: 60, y: 42 },
        ].map((p, i) => (
          <circle key={i} cx={p.x} cy={p.y} r="8" fill="#FF758F" stroke="#231F20" strokeWidth="1.2" />
        ))}
      </g>

      {/* Ground road baseline */}
      <line x1="0" y1="197" x2="1200" y2="197" stroke="#231F20" strokeWidth="2" opacity="0.35" />
      <StreetDetailsStrip />
    </svg>
  );
}

function HaNgoMonHueSvg() {
  return (
    <svg
      viewBox="0 0 1200 210"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
      className="h-full w-full"
    >
      {/* Bright summer sun with rays */}
      <circle cx="995" cy="54" r="28" fill="#FFB703" opacity="0.38" />
      <circle cx="995" cy="54" r="18" fill="#FF6B2B" opacity="0.28" />

      {/* ====== KINH THÀNH HUẾ — NGỌ MÔN & LẦU NGŨ PHỤNG ====== */}
      <g transform="translate(275, 14)">
        {/* Lầu Ngũ Phụng — Center Golden-Yellow Glazed Roof (Hoàng Lưu Ly) */}
        <path
          d="M 222 46 Q 254 36 272 16 L 378 16 Q 396 36 428 46 Z"
          fill="#FFB703"
          stroke="#231F20"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path d="M 214 44 Q 222 36 226 44 M 424 44 Q 428 36 436 44" stroke="#231F20" strokeWidth="1.8" strokeLinecap="round" />
        <rect x="252" y="46" width="146" height="22" fill="#B5382A" stroke="#231F20" strokeWidth="1.7" />
        {[274, 300, 325, 350, 376].map((x) => (
          <line key={x} x1={x} y1="46" x2={x} y2="68" stroke="#FFB703" strokeWidth="2.4" />
        ))}

        {/* Second Tier Center Golden Roof */}
        <path
          d="M 196 86 Q 230 78 248 66 L 402 66 Q 420 78 454 86 Z"
          fill="#FFB703"
          stroke="#231F20"
          strokeWidth="2"
          strokeLinejoin="round"
        />

        {/* Flanking Turquoise-Green Glazed Side Roofs (Thanh Lưu Ly) — Left Wing */}
        <path
          d="M 48 92 Q 78 82 96 64 L 182 64 Q 198 78 214 88 Z"
          fill="#1B998B"
          stroke="#231F20"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path
          d="M 76 66 Q 94 58 106 46 L 168 46 Q 180 58 196 66 Z"
          fill="#2A9D8F"
          stroke="#231F20"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />

        {/* Flanking Turquoise-Green Glazed Side Roofs (Thanh Lưu Ly) — Right Wing */}
        <path
          d="M 436 88 Q 452 78 468 64 L 554 64 Q 572 82 602 92 Z"
          fill="#1B998B"
          stroke="#231F20"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path
          d="M 454 66 Q 470 58 482 46 L 544 46 Q 556 58 574 66 Z"
          fill="#2A9D8F"
          stroke="#231F20"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />

        {/* Vermilion colonnade under Ngũ Phụng */}
        <rect x="76" y="88" width="498" height="24" fill="#9E2A2B" stroke="#231F20" strokeWidth="1.8" />
        {Array.from({ length: 14 }, (_, i) => (
          <line key={i} x1={96 + i * 35} y1="88" x2={96 + i * 35} y2="112" stroke="#FFB703" strokeWidth="2.2" />
        ))}

        {/* U-Shaped Fortified Ngọ Môn Stone Base */}
        {/* Central main wall */}
        <rect x="130" y="112" width="390" height="72" fill="#D5CEC2" stroke="#231F20" strokeWidth="2" />
        {/* Forward-projecting Left Bastion Wing */}
        <path d="M 24 112 L 154 112 L 154 184 L 24 184 Z" fill="#C4BCAE" stroke="#231F20" strokeWidth="2" />
        {/* Forward-projecting Right Bastion Wing */}
        <path d="M 496 112 L 626 112 L 626 184 L 496 184 Z" fill="#C4BCAE" stroke="#231F20" strokeWidth="2" />
        {/* Wing side arches */}
        <path d="M 70 184 L 70 148 A 18 18 0 0 1 106 148 L 106 184 Z" fill="#463E3A" stroke="#231F20" strokeWidth="1.8" />
        <path d="M 544 184 L 544 148 A 18 18 0 0 1 580 148 L 580 184 Z" fill="#463E3A" stroke="#231F20" strokeWidth="1.8" />
        {/* Central 3 imperial entrances */}
        <path d="M 206 184 L 206 146 A 20 20 0 0 1 246 146 L 246 184 Z" fill="#463E3A" stroke="#231F20" strokeWidth="2" />
        <rect x="296" y="132" width="58" height="52" fill="#2E2826" stroke="#FFB703" strokeWidth="2" />
        <path d="M 404 184 L 404 146 A 20 20 0 0 1 444 146 L 444 184 Z" fill="#463E3A" stroke="#231F20" strokeWidth="2" />
      </g>

      {/* Left Traditional Nhà Rường Huế silhouette */}
      <g transform="translate(52, 128)" opacity="0.5">
        <path d="M 0 34 L 26 10 L 122 10 L 148 34 Z" fill="#1B998B" fillOpacity="0.32" stroke="#231F20" strokeWidth="1.6" />
        <rect x="18" y="34" width="112" height="35" fill="#FFF4DA" stroke="#231F20" strokeWidth="1.5" />
      </g>

      <line x1="0" y1="197" x2="1200" y2="197" stroke="#231F20" strokeWidth="2" opacity="0.35" />
      <StreetDetailsStrip />
    </svg>
  );
}

function ThuHoiAnSvg() {
  const lanterns = [
    { x: 250, y: 66, c: "#E63946" },
    { x: 350, y: 76, c: "#FFB703" },
    { x: 455, y: 74, c: "#1B998B" },
    { x: 560, y: 66, c: "#FF6B2B" },
    { x: 665, y: 76, c: "#FFB703" },
    { x: 770, y: 72, c: "#E63946" },
    { x: 875, y: 64, c: "#1B998B" },
  ];

  return (
    <svg
      viewBox="0 0 1200 210"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
      className="h-full w-full"
    >
      {/* ====== PHỐ CỔ HỘI AN — Warm Yellow Shophouses & Silk Lanterns ====== */}
      {/* Shophouse Row */}
      <g transform="translate(150, 56)">
        {/* House 1 */}
        <polygon points="0,56 75,26 150,56" fill="#8D5524" stroke="#231F20" strokeWidth="2" strokeLinejoin="round" />
        <rect x="12" y="56" width="126" height="86" fill="#F6BD60" stroke="#231F20" strokeWidth="2" />
        <rect x="34" y="72" width="24" height="30" fill="#6B4226" stroke="#231F20" strokeWidth="1.6" />
        <rect x="92" y="72" width="24" height="30" fill="#6B4226" stroke="#231F20" strokeWidth="1.6" />
        <rect x="52" y="108" width="46" height="34" fill="#5C3A21" stroke="#231F20" strokeWidth="1.6" />

        {/* House 2 — 2-story classic Hội An yellow facade */}
        <polygon points="150,40 245,8 340,40" fill="#7F4F24" stroke="#231F20" strokeWidth="2" strokeLinejoin="round" />
        <rect x="160" y="40" width="170" height="102" fill="#F2C14E" stroke="#231F20" strokeWidth="2" />
        {/* Wooden upper balcony */}
        <rect x="172" y="76" width="146" height="8" fill="#6B4226" stroke="#231F20" strokeWidth="1.5" />
        {[186, 224, 262, 298].map((wx) => (
          <rect key={wx} x={wx} y="48" width="22" height="26" fill="#5C3A21" stroke="#231F20" strokeWidth="1.5" />
        ))}
        <rect x="210" y="96" width="70" height="46" fill="#4A2E1B" stroke="#231F20" strokeWidth="1.8" />

        {/* Chùa Cầu miniature accent arch */}
        <g transform="translate(344, 48)">
          <path d="M 4 42 Q 58 14 112 42 L 106 50 L 10 50 Z" fill="#C84B31" stroke="#231F20" strokeWidth="2" strokeLinejoin="round" />
          <rect x="16" y="50" width="84" height="44" fill="#FFF4DA" stroke="#231F20" strokeWidth="1.8" />
          <path d="M 30 94 A 28 24 0 0 1 86 94 Z" fill="#1D4E89" fillOpacity="0.35" stroke="#231F20" strokeWidth="1.8" />
        </g>

        {/* House 3 */}
        <polygon points="466,46 555,14 644,46" fill="#8D5524" stroke="#231F20" strokeWidth="2" strokeLinejoin="round" />
        <rect x="478" y="46" width="154" height="96" fill="#F6BD60" stroke="#231F20" strokeWidth="2" />
        <rect x="502" y="64" width="26" height="28" fill="#1B998B" stroke="#231F20" strokeWidth="1.5" />
        <rect x="582" y="64" width="26" height="28" fill="#1B998B" stroke="#231F20" strokeWidth="1.5" />
        <rect x="526" y="102" width="58" height="40" fill="#5C3A21" stroke="#231F20" strokeWidth="1.7" />

        {/* House 4 */}
        <polygon points="644,58 725,28 806,58" fill="#7F4F24" stroke="#231F20" strokeWidth="2" strokeLinejoin="round" />
        <rect x="656" y="58" width="138" height="84" fill="#F2C14E" stroke="#231F20" strokeWidth="2" />
        <rect x="684" y="76" width="24" height="26" fill="#6B4226" stroke="#231F20" strokeWidth="1.5" />
        <rect x="742" y="76" width="24" height="26" fill="#6B4226" stroke="#231F20" strokeWidth="1.5" />
      </g>

      {/* Strung Catenary Cord + Colorful Hội An Silk Lanterns */}
      <path
        d="M 160 44 Q 400 84 600 58 T 1040 46"
        fill="none"
        stroke="#231F20"
        strokeWidth="2"
      />
      {lanterns.map((l, idx) => (
        <g key={idx} transform={`translate(${l.x}, ${l.y})`}>
          <line x1="0" y1="-14" x2="0" y2="-4" stroke="#231F20" strokeWidth="1.5" />
          <rect x="-5" y="-6" width="10" height="3" fill="#231F20" />
          <ellipse cx="0" cy="6" rx="11" ry="13" fill={l.c} stroke="#231F20" strokeWidth="1.8" />
          <ellipse cx="0" cy="6" rx="5.5" ry="13" fill="none" stroke="#231F20" strokeWidth="1" opacity="0.55" />
          <rect x="-5" y="18" width="10" height="3" fill="#231F20" />
          {/* Silk tassel */}
          <line x1="0" y1="21" x2="0" y2="29" stroke="#FFB703" strokeWidth="2.2" strokeLinecap="round" />
        </g>
      ))}

      <line x1="0" y1="197" x2="1200" y2="197" stroke="#231F20" strokeWidth="2" opacity="0.35" />
      <StreetDetailsStrip />
    </svg>
  );
}

function DongChoHoaSvg() {
  return (
    <svg
      viewBox="0 0 1200 210"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
      className="h-full w-full"
    >
      {/* ====== CHỢ HOA 29 TẾT & MÁI NHÀ ẤM ĐÓN GIAO THỪA ====== */}
      {/* Left Flower Market Stall (Gian hàng hoa đào & quất) */}
      <g transform="translate(155, 86)">
        {/* Striped festive awning */}
        <path d="M 0 30 L 18 8 L 210 8 L 228 30 Z" fill="#E63946" stroke="#231F20" strokeWidth="2" strokeLinejoin="round" />
        {[34, 78, 122, 166].map((x) => (
          <polygon key={x} points={`${x},8 ${x + 22},8 ${x + 26},30 ${x - 4},30`} fill="#FFFBF0" stroke="#231F20" strokeWidth="1.4" />
        ))}
        <line x1="16" y1="30" x2="16" y2="112" stroke="#231F20" strokeWidth="2.2" />
        <line x1="212" y1="30" x2="212" y2="112" stroke="#231F20" strokeWidth="2.2" />
        {/* Potted Peach & Kumquat Trees on display */}
        {[56, 114, 172].map((tx, i) => (
          <g key={tx} transform={`translate(${tx}, 84)`}>
            <path d="M -12 28 L -15 10 L 15 10 L 12 28 Z" fill="#FFFBF0" stroke="#231F20" strokeWidth="1.6" />
            <line x1="-13" y1="17" x2="13" y2="17" stroke="#1D4E89" strokeWidth="1.8" />
            {i === 1 ? (
              <>
                <circle cx="0" cy="-6" r="18" fill="#FF758F" stroke="#231F20" strokeWidth="1.6" />
                <circle cx="-7" cy="-10" r="4" fill="#E63946" />
                <circle cx="7" cy="-4" r="4" fill="#FFB703" />
              </>
            ) : (
              <>
                <circle cx="0" cy="-5" r="16" fill="#1B998B" stroke="#231F20" strokeWidth="1.6" />
                <circle cx="-6" cy="-8" r="3.5" fill="#FF6B2B" />
                <circle cx="6" cy="-2" r="3.5" fill="#FFB703" />
                <circle cx="-1" cy="2" r="3.5" fill="#FF6B2B" />
              </>
            )}
          </g>
        ))}
      </g>

      {/* Center Warm-Lit Family Home Ready for Giao Thừa */}
      <g transform="translate(468, 44)">
        {/* Warm golden evening glow behind roof */}
        <circle cx="132" cy="70" r="78" fill="#FFB703" opacity="0.22" />
        {/* Vietnamese red-tiled family roof */}
        <polygon points="0,68 132,10 264,68" fill="#E63946" stroke="#231F20" strokeWidth="2.4" strokeLinejoin="round" />
        <rect x="24" y="68" width="216" height="86" fill="#FFF4DA" stroke="#231F20" strokeWidth="2.2" />
        {/* Warm glowing windows */}
        <rect x="44" y="88" width="38" height="34" rx="3" fill="#FFB703" stroke="#231F20" strokeWidth="2" />
        <line x1="63" y1="88" x2="63" y2="122" stroke="#231F20" strokeWidth="1.6" />
        <line x1="44" y1="105" x2="82" y2="105" stroke="#231F20" strokeWidth="1.6" />

        <rect x="182" y="88" width="38" height="34" rx="3" fill="#FFB703" stroke="#231F20" strokeWidth="2" />
        <line x1="201" y1="88" x2="201" y2="122" stroke="#231F20" strokeWidth="1.6" />
        <line x1="182" y1="105" x2="220" y2="105" stroke="#231F20" strokeWidth="1.6" />

        {/* Front door flanked by Red Tết Parallel Banners (Câu đối đỏ) */}
        <rect x="106" y="92" width="52" height="62" fill="#8D5524" stroke="#231F20" strokeWidth="2" />
        <rect x="92" y="90" width="10" height="52" fill="#E63946" stroke="#231F20" strokeWidth="1.4" />
        <rect x="162" y="90" width="10" height="52" fill="#E63946" stroke="#231F20" strokeWidth="1.4" />
        <line x1="97" y1="98" x2="97" y2="134" stroke="#FFB703" strokeWidth="2" strokeDasharray="4 3" />
        <line x1="167" y1="98" x2="167" y2="134" stroke="#FFB703" strokeWidth="2" strokeDasharray="4 3" />

        {/* Hanging red lanterns under eaves */}
        <circle cx="38" cy="76" r="7" fill="#E63946" stroke="#231F20" strokeWidth="1.5" />
        <circle cx="226" cy="76" r="7" fill="#E63946" stroke="#231F20" strokeWidth="1.5" />
      </g>

      {/* Right Flower Stall with Yellow Apricot Blossoms (Hoa Mai) */}
      <g transform="translate(808, 92)">
        <path d="M 0 26 L 16 6 L 180 6 L 196 26 Z" fill="#FFB703" stroke="#231F20" strokeWidth="2" strokeLinejoin="round" />
        <line x1="16" y1="26" x2="16" y2="105" stroke="#231F20" strokeWidth="2" />
        <line x1="180" y1="26" x2="180" y2="105" stroke="#231F20" strokeWidth="2" />
        {[66, 130].map((tx) => (
          <g key={tx} transform={`translate(${tx}, 78)`}>
            <path d="M -11 26 L -14 10 L 14 10 L 11 26 Z" fill="#E63946" stroke="#231F20" strokeWidth="1.6" />
            <circle cx="0" cy="-6" r="16" fill="#FFB703" stroke="#231F20" strokeWidth="1.6" />
            <circle cx="-6" cy="-9" r="3.5" fill="#FFFBF0" />
            <circle cx="6" cy="-4" r="3.5" fill="#FF6B2B" />
          </g>
        ))}
      </g>

      <line x1="0" y1="197" x2="1200" y2="197" stroke="#231F20" strokeWidth="2" opacity="0.35" />
      <StreetDetailsStrip />
    </svg>
  );
}

export function HeritageParallax({
  seasonId,
  enableTrend2026,
  className,
}: HeritageParallaxProps) {
  const signs = STREET_SIGNS[seasonId][enableTrend2026 ? "trend" : "classic"];

  return (
    <div
      className={cn(
        "relative w-full overflow-hidden select-none pointer-events-none",
        className
      )}
    >
      {/* Roadside Vietnamese Hand-Painted Street Signs / Banners */}
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center sm:justify-between gap-2 px-4 pb-2">
        {signs.map((signText, idx) => (
          <div
            key={signText}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg border-2 px-2.5 py-1 text-[11px] sm:text-xs font-extrabold tracking-tight shadow-festive-sm",
              SIGN_STYLES[idx % SIGN_STYLES.length]
            )}
          >
            <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current opacity-70" />
            <span>{signText}</span>
          </div>
        ))}
      </div>

      {/* Architectural Cultural Landmark Horizon */}
      <div className="heritage-bg-layer relative h-32 sm:h-44 w-full">
        {seasonId === "xuan" && <XuanDoanMonSvg />}
        {seasonId === "ha" && <HaNgoMonHueSvg />}
        {seasonId === "thu" && <ThuHoiAnSvg />}
        {seasonId === "dong" && <DongChoHoaSvg />}
      </div>
    </div>
  );
}
