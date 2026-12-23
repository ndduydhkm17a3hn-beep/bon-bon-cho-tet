"use client";

import React, { useId } from "react";
import { motion } from "motion/react";
import type { OutfitType, VehicleType } from "@/types/recap";
import { cn } from "@/lib/utils";

/* =========================================================================
   1. VEHICLE ILLUSTRATION — Xe máy chở hoa đào & Ô tô chở cây quất
      with authentic Áo Dài, Cổ phục Nhật Bình (5-color sleeves + blue mấn),
      or Áo Bà Ba (+ khăn rằn checkered scarf)
   ========================================================================= */

export interface VehicleIllustrationProps {
  vehicle: VehicleType;
  outfit: OutfitType;
  className?: string;
  tilted?: boolean;
}

function RiderPortrait({
  outfit,
  mode,
}: {
  outfit: OutfitType;
  mode: "motorbike" | "car";
}) {
  const isCar = mode === "car";
  const tx = isCar ? 105 : 108;
  const ty = isCar ? 58 : 44;

  return (
    <g transform={`translate(${tx}, ${ty})`}>
      {/* Headpiece behind hair if needed */}
      {outfit === "ao-ba-ba" && !isCar && (
        /* Nón lá slung playfully on the back */
        <g transform="translate(-14, 14) rotate(-25)">
          <path
            d="M -16 8 L 0 -10 L 16 8 Q 0 12 -16 8 Z"
            fill="#F6D58E"
            stroke="#231F20"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <line x1="-10" y1="4" x2="10" y2="4" stroke="#C9963B" strokeWidth="1.2" />
          <line x1="-6" y1="0" x2="6" y2="0" stroke="#C9963B" strokeWidth="1.2" />
        </g>
      )}

      {/* Hair / Bun */}
      <circle cx="-11" cy="3" r="6" fill="#231F20" />
      <circle cx="0" cy="0" r="12" fill="#231F20" />

      {/* Face */}
      <circle cx="2" cy="2" r="10.5" fill="#FFE0C2" stroke="#231F20" strokeWidth="2.2" />
      {/* Bangs */}
      <path
        d="M -7 -2 Q 0 -11 10 -4 Q 6 -7 -2 -6 Q -6 -5 -7 -2 Z"
        fill="#231F20"
      />
      {/* Joyful Eyes & Rosy Cheeks */}
      <path d="M 1 1 Q 3 -1 5 1" fill="none" stroke="#231F20" strokeWidth="1.7" strokeLinecap="round" />
      <path d="M 7.5 1 Q 9.5 -1 11 1" fill="none" stroke="#231F20" strokeWidth="1.7" strokeLinecap="round" />
      <circle cx="0.5" cy="4.5" r="2" fill="#FF758F" opacity="0.65" />
      <circle cx="10.5" cy="4.5" r="2" fill="#FF758F" opacity="0.65" />
      <path d="M 4 5.5 Q 6.5 8 9 5.5" fill="none" stroke="#231F20" strokeWidth="1.6" strokeLinecap="round" />

      {/* Headwear per outfit */}
      {outfit === "ao-dai" && (
        /* Festive red & gold khăn đóng */
        <g>
          <path
            d="M -10 -5 Q 1 -15 11 -5 Q 1 -10 -10 -5 Z"
            fill="#E63946"
            stroke="#231F20"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <circle cx="2" cy="-10" r="2.2" fill="#FFB703" stroke="#231F20" strokeWidth="1" />
        </g>
      )}

      {outfit === "co-phuc" && (
        /* Authentic Royal-Blue Mấn headpiece (Khăn vấn Nhật Bình) */
        <g>
          <path
            d="M -11 -4 C -10 -15, 11 -15, 12 -4 C 7 -8, -5 -8, -11 -4 Z"
            fill="#1D4E89"
            stroke="#231F20"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path
            d="M -9 -8 Q 1 -12 10 -8"
            fill="none"
            stroke="#FFB703"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          {/* Gold royal ornament pin at front of mấn */}
          <circle cx="3" cy="-9.5" r="2.5" fill="#FFB703" stroke="#231F20" strokeWidth="1.2" />
        </g>
      )}

      {outfit === "ao-ba-ba" && isCar && (
        /* Miniature Nón lá tilted playfully in car */
        <path
          d="M -13 -5 L 1 -15 L 14 -5 Q 1 -3 -13 -5 Z"
          fill="#F6D58E"
          stroke="#231F20"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
      )}

      {/* Torso & Authentic Outfit Details */}
      {outfit === "ao-dai" && (
        <g>
          {/* Flowing trailing silk flap for motorbike */}
          {!isCar && (
            <path
              d="M -6 25 C -20 30, -32 34, -40 43 C -30 47, -14 45, -3 38 Z"
              fill="#E63946"
              stroke="#231F20"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
          )}
          {/* Main vermilion Áo Dài bodice */}
          <path
            d="M -9 13 L 10 13 L 13 38 L -11 38 Z"
            fill="#E63946"
            stroke="#231F20"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          {/* Mandarin collar & golden lotus medallion */}
          <rect x="-4" y="11" width="9" height="4" rx="1.5" fill="#FFB703" stroke="#231F20" strokeWidth="1.4" />
          <circle cx="2" cy="24" r="4.2" fill="#FFB703" stroke="#231F20" strokeWidth="1.2" />
          <circle cx="2" cy="24" r="1.5" fill="#E63946" />
          {/* Arm reaching forward */}
          <path
            d="M 4 17 L 24 23 L 22 29 L 2 24 Z"
            fill="#E63946"
            stroke="#231F20"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <circle cx="24" cy="26" r="3.4" fill="#FFE0C2" stroke="#231F20" strokeWidth="1.8" />
          {/* White silk trousers */}
          {!isCar && (
            <path
              d="M -7 38 L 9 38 L 16 56 L 6 58 L 0 46 L -8 56 Z"
              fill="#FFFBF0"
              stroke="#231F20"
              strokeWidth="2"
              strokeLinejoin="round"
            />
          )}
        </g>
      )}

      {outfit === "co-phuc" && (
        /* Authentic Cổ phục Nhật Bình: Ivory-white robe + circular gold medallions + 5-color sleeve stripes */
        <g>
          {/* Trailing ivory robe hem */}
          {!isCar && (
            <path
              d="M -8 24 C -22 30, -34 36, -41 45 C -29 48, -15 44, -4 37 Z"
              fill="#FFFDF5"
              stroke="#231F20"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
          )}
          {/* Ivory-white Nhật Bình robe */}
          <path
            d="M -11 13 L 11 13 L 14 39 L -12 39 Z"
            fill="#FFFDF5"
            stroke="#231F20"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          {/* Characteristic rectangular Nhật Bình royal collar border */}
          <path
            d="M -7 12 L 9 12 L 9 20 L -7 20 Z"
            fill="#1D4E89"
            stroke="#231F20"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <rect x="-5" y="14" width="12" height="4" fill="#FFB703" />
          {/* Circular royal medallions (Đoàn phượng) on ivory silk */}
          <circle cx="-3" cy="27" r="3.6" fill="#FFB703" stroke="#E63946" strokeWidth="1.1" />
          <circle cx="6" cy="31" r="3.2" fill="#FFB703" stroke="#1D4E89" strokeWidth="1.1" />
          {/* Wide Nhật Bình Sleeve with AUTHENTIC 5-COLOR STRIPES: Vàng - Đỏ - Xanh chàm - Trắng - Xanh lục */}
          <g transform="translate(2, 17) rotate(12)">
            <path
              d="M 0 0 L 23 0 L 24 12 L -1 10 Z"
              fill="#FFFDF5"
              stroke="#231F20"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            {/* 5-color Ngũ sắc sleeve cuff bands */}
            <rect x="7" y="1" width="3" height="9.2" fill="#FFB703" />
            <rect x="10" y="1" width="3" height="9.5" fill="#E63946" />
            <rect x="13" y="1" width="3" height="9.8" fill="#1D4E89" />
            <rect x="16" y="1" width="3" height="10" fill="#FFFBF0" />
            <rect x="19" y="1" width="3.5" height="10" fill="#1B998B" />
            <path
              d="M 0 0 L 23 0 L 24 12 L -1 10 Z"
              fill="none"
              stroke="#231F20"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <circle cx="25" cy="6" r="3.3" fill="#FFE0C2" stroke="#231F20" strokeWidth="1.8" />
          </g>
          {!isCar && (
            <path
              d="M -8 39 L 10 39 L 16 56 L 6 58 L 0 46 L -8 56 Z"
              fill="#FFFBF0"
              stroke="#231F20"
              strokeWidth="2"
              strokeLinejoin="round"
            />
          )}
        </g>
      )}

      {outfit === "ao-ba-ba" && (
        /* Southern Vietnamese Áo Bà Ba + Khăn rằn checkered scarf */
        <g>
          {/* Jade-teal Áo Bà Ba shirt */}
          <path
            d="M -10 13 L 10 13 L 13 38 L -11 38 Z"
            fill="#1B998B"
            stroke="#231F20"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          {/* Front button placket & pockets */}
          <line x1="2" y1="14" x2="2" y2="37" stroke="#231F20" strokeWidth="1.3" />
          <rect x="-7" y="29" width="6" height="5" rx="1" fill="#14746F" stroke="#231F20" strokeWidth="1.2" />
          {/* Authentic Khăn Rằn checkered scarf around neck */}
          <g>
            <path
              d="M -9 12 Q 2 18 11 12 L 10 18 Q 1 23 -9 17 Z"
              fill="#FFFBF0"
              stroke="#231F20"
              strokeWidth="1.6"
            />
            {/* Checkered squares */}
            <rect x="-6" y="13" width="3" height="3" fill="#231F20" />
            <rect x="0" y="14.5" width="3" height="3" fill="#231F20" />
            <rect x="6" y="13" width="3" height="3" fill="#231F20" />
            {/* Flowing checkered scarf tail */}
            {!isCar && (
              <g>
                <path
                  d="M -8 15 C -18 17, -25 22, -31 27 L -26 32 C -19 27, -14 23, -6 20 Z"
                  fill="#FFFBF0"
                  stroke="#231F20"
                  strokeWidth="1.6"
                  strokeLinejoin="round"
                />
                <circle cx="-15" cy="20" r="1.5" fill="#231F20" />
                <circle cx="-21" cy="24" r="1.5" fill="#231F20" />
                <circle cx="-26" cy="28" r="1.5" fill="#231F20" />
              </g>
            )}
          </g>
          {/* Arm reaching forward */}
          <path
            d="M 4 18 L 24 23 L 22 29 L 2 24 Z"
            fill="#1B998B"
            stroke="#231F20"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <circle cx="24" cy="26" r="3.4" fill="#FFE0C2" stroke="#231F20" strokeWidth="1.8" />
          {/* Traditional dark brown/black trousers */}
          {!isCar && (
            <path
              d="M -7 38 L 9 38 L 16 56 L 6 58 L 0 46 L -8 56 Z"
              fill="#3A2F2F"
              stroke="#231F20"
              strokeWidth="2"
              strokeLinejoin="round"
            />
          )}
        </g>
      )}
    </g>
  );
}

export function VehicleIllustration({
  vehicle,
  outfit,
  className,
  tilted = false,
}: VehicleIllustrationProps) {
  const uid = useId();
  const carClipId = `car-window-clip-${uid}`;

  return (
    <svg
      viewBox="0 0 220 150"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label={
        vehicle === "xe-may"
          ? "Xe máy chở hoa đào ngày Tết"
          : "Ô tô chở cây quất ngày Tết"
      }
      className={cn(
        "select-none transition-transform duration-200 ease-out",
        tilted && "-rotate-3 -translate-y-0.5",
        className
      )}
    >
      {/* Soft festive ground shadow */}
      <ellipse cx="112" cy="137" rx="76" ry="7" fill="#231F20" opacity="0.14" />

      {vehicle === "xe-may" ? (
        <g>
          {/* ====== CÀNH ĐÀO NHẬT TÂN (Peach Blossom Branch strapped on back) ====== */}
          <g>
            {/* Wooden branches arching gracefully behind rider */}
            <path
              d="M 76 92 C 56 80, 38 66, 20 44"
              stroke="#6B4226"
              strokeWidth="4.5"
              strokeLinecap="round"
            />
            <path
              d="M 55 77 C 46 62, 46 46, 52 28"
              stroke="#6B4226"
              strokeWidth="3.2"
              strokeLinecap="round"
            />
            <path
              d="M 41 64 C 28 60, 18 64, 12 72"
              stroke="#6B4226"
              strokeWidth="2.8"
              strokeLinecap="round"
            />
            <path
              d="M 65 84 C 74 68, 72 54, 68 42"
              stroke="#6B4226"
              strokeWidth="2.6"
              strokeLinecap="round"
            />
            {/* Fresh green spring leaves */}
            <ellipse cx="32" cy="54" rx="5.5" ry="2.6" transform="rotate(-35 32 54)" fill="#1B998B" stroke="#231F20" strokeWidth="1.2" />
            <ellipse cx="56" cy="48" rx="5.5" ry="2.6" transform="rotate(28 56 48)" fill="#1B998B" stroke="#231F20" strokeWidth="1.2" />
            <ellipse cx="26" cy="68" rx="5" ry="2.4" transform="rotate(-15 26 68)" fill="#1B998B" stroke="#231F20" strokeWidth="1.2" />
            {/* Pink Peach Blossoms (Hoa Đào) */}
            {[
              { x: 20, y: 42, s: 1 },
              { x: 38, y: 50, s: 0.9 },
              { x: 52, y: 28, s: 1.05 },
              { x: 46, y: 63, s: 0.85 },
              { x: 15, y: 71, s: 0.9 },
              { x: 67, y: 42, s: 0.85 },
              { x: 31, y: 34, s: 0.75 },
            ].map((b, i) => (
              <g key={i} transform={`translate(${b.x}, ${b.y}) scale(${b.s})`}>
                <circle cx="0" cy="-5" r="4.2" fill="#FF758F" stroke="#231F20" strokeWidth="1.1" />
                <circle cx="4.8" cy="-1.5" r="4.2" fill="#FF8FA3" stroke="#231F20" strokeWidth="1.1" />
                <circle cx="3" cy="4.2" r="4.2" fill="#FF758F" stroke="#231F20" strokeWidth="1.1" />
                <circle cx="-3" cy="4.2" r="4.2" fill="#FF8FA3" stroke="#231F20" strokeWidth="1.1" />
                <circle cx="-4.8" cy="-1.5" r="4.2" fill="#FF758F" stroke="#231F20" strokeWidth="1.1" />
                <circle cx="0" cy="0" r="2.6" fill="#FFB703" />
              </g>
            ))}
            {/* Tiny dangling red lucky lì xì tag */}
            <g transform="translate(26, 75) rotate(12)">
              <rect x="-4" y="0" width="8" height="12" rx="1.5" fill="#E63946" stroke="#231F20" strokeWidth="1.3" />
              <circle cx="0" cy="5.5" r="2" fill="#FFB703" />
            </g>
          </g>

          {/* ====== RIDER ====== */}
          <RiderPortrait outfit={outfit} mode="motorbike" />

          {/* ====== MOTORBIKE CHASSIS (Classic Festive Scooter) ====== */}
          {/* Exhaust pipe */}
          <path
            d="M 54 115 L 88 112 L 88 119 L 54 121 Z"
            fill="#C7C9CC"
            stroke="#231F20"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          {/* Rear & Front Wheels */}
          {[72, 162].map((cx) => (
            <g key={cx}>
              <circle cx={cx} cy="119" r="18" fill="#231F20" />
              <circle cx={cx} cy="119" r="12" fill="#FFFBF0" stroke="#231F20" strokeWidth="2" />
              <circle cx={cx} cy="119" r="5" fill="#FFB703" stroke="#231F20" strokeWidth="1.8" />
            </g>
          ))}
          {/* Rear luggage rack */}
          <path
            d="M 55 88 L 86 88 L 82 95 L 58 95 Z"
            fill="#FFB703"
            stroke="#231F20"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          {/* Main vermilion scooter body */}
          <path
            d="M 60 112 C 62 94, 78 88, 108 91 L 128 98 L 138 72 L 154 74 C 166 86, 174 102, 176 116 L 142 116 L 130 118 L 60 118 Z"
            fill="#E63946"
            stroke="#231F20"
            strokeWidth="2.6"
            strokeLinejoin="round"
          />
          {/* Cream leg-shield trim & racing stripe */}
          <path
            d="M 134 78 L 148 79 C 155 89, 158 102, 158 113 L 132 113 C 134 100, 134 89, 134 78 Z"
            fill="#FFFBF0"
            stroke="#231F20"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M 72 103 L 120 103" stroke="#FFB703" strokeWidth="3.5" strokeLinecap="round" />
          {/* Front mudguard */}
          <path
            d="M 145 107 C 154 97, 172 97, 181 108 L 175 113 C 168 106, 156 106, 148 112 Z"
            fill="#E63946"
            stroke="#231F20"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          {/* Leather seat */}
          <path
            d="M 80 86 C 92 83, 112 83, 122 88 L 118 94 L 80 92 Z"
            fill="#6B4226"
            stroke="#231F20"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          {/* Handlebar & Golden Headlight */}
          <path
            d="M 134 71 L 146 61 L 156 64 L 152 75 Z"
            fill="#E63946"
            stroke="#231F20"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          {/* Headlight lens & cheerful sunbeam */}
          <ellipse cx="158" cy="68" rx="4.5" ry="6.5" fill="#FFB703" stroke="#231F20" strokeWidth="2" />
          <path d="M 164 63 L 182 57 L 182 78 L 164 73 Z" fill="#FFB703" opacity="0.28" />
          {/* Little rear Tết plate */}
          <rect x="51" y="96" width="16" height="9" rx="2" fill="#FFFBF0" stroke="#231F20" strokeWidth="1.6" />
          <line x1="54" y1="100.5" x2="64" y2="100.5" stroke="#E63946" strokeWidth="1.8" strokeLinecap="round" />
        </g>
      ) : (
        <g>
          {/* ====== CÂY QUẤT TỨ LIÊN (Kumquat Tree strapped on Car Roof) ====== */}
          <g transform="translate(106, 26)">
            {/* Blue-and-white Bát Tràng ceramic pot */}
            <path
              d="M -14 14 L 14 14 L 11 28 L -11 28 Z"
              fill="#FFFBF0"
              stroke="#231F20"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <path d="M -12 19 L 12 19 M -11 23 L 11 23" stroke="#1D4E89" strokeWidth="2" />
            {/* Trunk */}
            <rect x="-3" y="4" width="6" height="10" fill="#6B4226" stroke="#231F20" strokeWidth="1.6" />
            {/* Lush kumquat canopy */}
            <circle cx="0" cy="-8" r="17" fill="#1B998B" stroke="#231F20" strokeWidth="2.2" />
            <circle cx="-13" cy="-2" r="11" fill="#14746F" stroke="#231F20" strokeWidth="2" />
            <circle cx="13" cy="-2" r="11" fill="#1B998B" stroke="#231F20" strokeWidth="2" />
            <circle cx="0" cy="-16" r="11" fill="#22A699" stroke="#231F20" strokeWidth="2" />
            {/* Plump golden-orange kumquats */}
            {[
              { x: -11, y: -4, c: "#FF6B2B" },
              { x: -4, y: -15, c: "#FFB703" },
              { x: 6, y: -14, c: "#FF6B2B" },
              { x: 12, y: -3, c: "#FFB703" },
              { x: 2, y: -4, c: "#FF6B2B" },
              { x: -6, y: 3, c: "#FFB703" },
              { x: 8, y: 4, c: "#FF6B2B" },
            ].map((k, idx) => (
              <circle
                key={idx}
                cx={k.x}
                cy={k.y}
                r="3.6"
                fill={k.c}
                stroke="#231F20"
                strokeWidth="1.2"
              />
            ))}
            {/* Roof rack & tying straps */}
            <line x1="-26" y1="28" x2="26" y2="28" stroke="#231F20" strokeWidth="2.6" strokeLinecap="round" />
            <line x1="-18" y1="28" x2="-11" y2="17" stroke="#FFB703" strokeWidth="2" />
            <line x1="18" y1="28" x2="11" y2="17" stroke="#FFB703" strokeWidth="2" />
          </g>

          {/* ====== RETRO FESTIVE CAR BODY ====== */}
          {/* Cabin Roof (Warm Cream) */}
          <path
            d="M 56 88 L 72 55 C 76 50, 84 48, 128 48 C 142 48, 152 54, 162 86 Z"
            fill="#FFF4DA"
            stroke="#231F20"
            strokeWidth="2.6"
            strokeLinejoin="round"
          />
          {/* Window cutouts showing the Rider clearly */}
          <path
            d="M 76 57 L 125 57 C 136 57, 145 62, 152 84 L 68 84 Z"
            fill="#D8ECFF"
            stroke="#231F20"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          {/* Rider inside open/wide side window */}
          <clipPath id={carClipId}>
            <path d="M 76 57 L 125 57 C 136 57, 145 62, 152 84 L 68 84 Z" />
          </clipPath>
          <g clipPath={`url(#${carClipId})`}>
            <RiderPortrait outfit={outfit} mode="car" />
          </g>
          {/* Window pillar */}
          <line x1="87" y1="57" x2="84" y2="84" stroke="#231F20" strokeWidth="2.4" />

          {/* Main vermilion lower body */}
          <path
            d="M 32 92 C 34 86, 42 84, 56 84 L 164 84 C 180 85, 190 92, 192 104 L 192 119 C 192 123, 188 125, 182 125 L 40 125 C 34 125, 30 121, 30 116 Z"
            fill="#E63946"
            stroke="#231F20"
            strokeWidth="2.6"
            strokeLinejoin="round"
          />
          {/* Gold retro side trim stripe & door handle */}
          <path d="M 35 104 L 188 104" stroke="#FFB703" strokeWidth="4" strokeLinecap="round" />
          <line x1="112" y1="95" x2="122" y2="95" stroke="#231F20" strokeWidth="2.6" strokeLinecap="round" />

          {/* Headlight & Taillight */}
          <ellipse cx="188" cy="98" rx="4.5" ry="6.5" fill="#FFB703" stroke="#231F20" strokeWidth="2" />
          <path d="M 193 93 L 212 87 L 212 108 L 193 103 Z" fill="#FFB703" opacity="0.28" />
          <rect x="30" y="95" width="5.5" height="10" rx="2" fill="#FF6B2B" stroke="#231F20" strokeWidth="1.8" />

          {/* Chrome Bumpers */}
          <rect x="24" y="114" width="13" height="7" rx="3" fill="#FFFBF0" stroke="#231F20" strokeWidth="2" />
          <rect x="184" y="114" width="13" height="7" rx="3" fill="#FFFBF0" stroke="#231F20" strokeWidth="2" />

          {/* Wheels */}
          {[68, 156].map((cx) => (
            <g key={cx}>
              <circle cx={cx} cy="123" r="16" fill="#231F20" />
              <circle cx={cx} cy="123" r="10.5" fill="#FFFBF0" stroke="#231F20" strokeWidth="2" />
              <circle cx={cx} cy="123" r="4.5" fill="#FFB703" stroke="#231F20" strokeWidth="1.6" />
            </g>
          ))}
        </g>
      )}
    </svg>
  );
}

/* =========================================================================
   2. ĐÔNG HỒ FOLK-PRINT SVG STICKERS (Bold woodblock ink + flat folk fills)
   ========================================================================= */

export interface DongHoStickerProps {
  variant: "ngua" | "de" | "ca-chep" | "hoa-dao";
  className?: string;
}

export function DongHoSticker({ variant, className }: DongHoStickerProps) {
  return (
    <svg
      viewBox="0 0 80 80"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label={`Tranh dân gian Đông Hồ - ${variant}`}
      className={cn("select-none", className)}
    >
      {/* Giấy điệp organic stamp backing */}
      <rect
        x="4"
        y="4"
        width="72"
        height="72"
        rx="16"
        fill="#FFF8E7"
        stroke="#231F20"
        strokeWidth="2.6"
      />
      <rect
        x="9"
        y="9"
        width="62"
        height="62"
        rx="12"
        fill="none"
        stroke="#E63946"
        strokeWidth="1.4"
        strokeDasharray="4 3"
      />

      {variant === "ngua" && (
        /* Ngựa Bính Ngọ 2026 — Bold Đông Hồ woodblock horse */
        <g stroke="#231F20" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round">
          {/* Flowing folk cloud */}
          <path d="M 14 58 Q 22 53 30 58 Q 38 62 46 58" stroke="#1D4E89" strokeWidth="2" fill="none" />
          {/* Tail */}
          <path d="M 21 38 C 12 37, 11 47, 17 51 C 17 45, 20 43, 23 42 Z" fill="#FFB703" />
          {/* Horse body */}
          <path
            d="M 22 39 C 24 32, 39 31, 46 34 L 51 22 C 53 18, 59 17, 63 22 L 66 28 C 63 31, 58 31, 56 29 L 53 39 C 56 44, 59 50, 62 56 L 56 57 L 50 47 L 42 47 L 45 58 L 39 59 L 36 47 L 28 47 L 24 58 L 19 57 L 22 39 Z"
            fill="#E63946"
          />
          {/* Decorative folk saddlecloth */}
          <path d="M 31 33 Q 38 41 46 34 L 44 43 Q 37 46 30 42 Z" fill="#FFB703" />
          <circle cx="38" cy="39" r="2.2" fill="#1D4E89" stroke="none" />
          {/* Flowing woodblock mane */}
          <path d="M 51 22 C 46 21, 43 26, 47 29 C 43 30, 44 34, 48 34" fill="#FFB703" />
          {/* Eye */}
          <circle cx="57" cy="23" r="1.4" fill="#231F20" stroke="none" />
        </g>
      )}

      {variant === "de" && (
        /* Dê Đinh Mùi 2027 — Joyful Đông Hồ lucky goat */
        <g stroke="#231F20" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round">
          {/* Curled Horns */}
          <path d="M 50 23 C 46 13, 36 14, 37 22" fill="none" stroke="#8D5524" strokeWidth="3" />
          <path d="M 54 22 C 55 13, 64 13, 63 21" fill="none" stroke="#8D5524" strokeWidth="3" />
          {/* Body */}
          <path
            d="M 20 42 C 20 33, 35 32, 47 34 L 51 24 C 55 21, 63 23, 65 29 C 63 33, 58 34, 56 34 L 54 44 L 56 58 L 50 58 L 48 48 L 33 48 L 31 58 L 25 58 L 26 47 L 20 42 Z"
            fill="#FFB703"
          />
          {/* Folk beard */}
          <path d="M 60 33 L 58 40 L 63 36 Z" fill="#FFFBF0" />
          {/* Auspicious red Đông Hồ medallion on flank */}
          <circle cx="36" cy="40" r="6" fill="#E63946" />
          <circle cx="36" cy="40" r="2.2" fill="#FFFBF0" stroke="none" />
          {/* Leaf sprig beneath */}
          <path d="M 18 62 Q 40 57 62 62" stroke="#1B998B" strokeWidth="2" fill="none" />
          {/* Eye */}
          <circle cx="57" cy="27" r="1.5" fill="#231F20" stroke="none" />
        </g>
      )}

      {variant === "ca-chep" && (
        /* Lý Ngư Vọng Nguyệt — Đông Hồ leaping carp & golden moon */
        <g stroke="#231F20" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round">
          {/* Golden Moon */}
          <circle cx="24" cy="24" r="8" fill="#FFB703" />
          {/* Water waves */}
          <path d="M 15 61 Q 24 55 33 61 T 51 61 T 65 61" fill="none" stroke="#1D4E89" strokeWidth="2.2" />
          {/* Curved Carp body */}
          <path
            d="M 25 46 C 28 31, 45 22, 59 29 C 62 39, 53 53, 39 54 L 30 61 L 31 52 L 22 54 Z"
            fill="#E63946"
          />
          {/* Dorsal & belly fins */}
          <path d="M 35 28 C 39 20, 48 19, 53 24" fill="#FFB703" />
          <path d="M 45 48 C 51 54, 57 53, 59 48" fill="#1D4E89" />
          {/* Woodblock scales */}
          <path d="M 37 36 Q 41 40 37 44 M 44 33 Q 48 38 44 43 M 50 32 Q 54 36 50 40" fill="none" stroke="#FFFBF0" strokeWidth="1.6" />
          {/* Eye & whisker */}
          <circle cx="53" cy="31" r="2" fill="#FFFBF0" />
          <circle cx="53.5" cy="31" r="1" fill="#231F20" stroke="none" />
          <path d="M 59 31 Q 64 34 62 39" fill="none" stroke="#231F20" strokeWidth="1.6" />
        </g>
      )}

      {variant === "hoa-dao" && (
        /* Nhành Hoa Đào Đông Hồ — Woodblock peach blossom sprig */
        <g stroke="#231F20" strokeWidth="2.1" strokeLinejoin="round" strokeLinecap="round">
          {/* Ink-brushed branch */}
          <path d="M 16 62 C 26 50, 42 40, 62 22" stroke="#8D5524" strokeWidth="3.8" fill="none" />
          <path d="M 35 45 C 32 34, 34 26, 38 18" stroke="#8D5524" strokeWidth="2.8" fill="none" />
          {/* Folk jade leaves */}
          <path d="M 24 54 C 16 48, 17 41, 25 44 Z" fill="#1B998B" />
          <path d="M 49 34 C 57 35, 62 41, 54 44 Z" fill="#1B998B" />
          {/* Main 5-petal blossom */}
          <g transform="translate(46, 34)">
            {[0, 72, 144, 216, 288].map((deg) => (
              <ellipse
                key={deg}
                cx="0"
                cy="-9"
                rx="5.5"
                ry="7"
                fill="#E63946"
                transform={`rotate(${deg})`}
              />
            ))}
            <circle cx="0" cy="0" r="4.5" fill="#FFB703" />
          </g>
          {/* Secondary blossom */}
          <g transform="translate(29, 27) scale(0.72)">
            {[0, 72, 144, 216, 288].map((deg) => (
              <ellipse
                key={deg}
                cx="0"
                cy="-9"
                rx="5.5"
                ry="7"
                fill="#FF758F"
                transform={`rotate(${deg})`}
              />
            ))}
            <circle cx="0" cy="0" r="4.5" fill="#FFB703" />
          </g>
          {/* Red bud */}
          <circle cx="60" cy="21" r="4.2" fill="#E63946" />
        </g>
      )}
    </svg>
  );
}

/* =========================================================================
   3. TRỐNG ĐỒNG ĐÔNG SƠN RING — 14-ray sun star + concentric bands + Chim Lạc
   ========================================================================= */

export interface DongSonDrumRingProps {
  className?: string;
}

const SUN_RAYS_14 = Array.from({ length: 14 }, (_, i) => i * (360 / 14));
const CHIM_LAC_8 = Array.from({ length: 8 }, (_, i) => i * 45);
const DOTS_36 = Array.from({ length: 36 }, (_, i) => i * 10);

export function DongSonDrumRing({ className }: DongSonDrumRingProps) {
  return (
    <svg
      viewBox="0 0 400 400"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={cn("animate-spin-slow select-none pointer-events-none", className)}
    >
      <g transform="translate(200, 200)" stroke="currentColor">
        {/* Outer Bronze Rim Rings */}
        <circle cx="0" cy="0" r="192" strokeWidth="2.5" />
        <circle cx="0" cy="0" r="184" strokeWidth="1.2" />
        <circle cx="0" cy="0" r="172" strokeWidth="1.5" strokeDasharray="3 5" />

        {/* Concentric Ring enclosing Chim Lạc frieze */}
        <circle cx="0" cy="0" r="164" strokeWidth="1.8" />
        <circle cx="0" cy="0" r="118" strokeWidth="1.8" />

        {/* Stylized Chim Lạc birds flying COUNTERCLOCKWISE */}
        {CHIM_LAC_8.map((deg) => (
          <g key={deg} transform={`rotate(${deg}) translate(0, -141)`}>
            {/* Long slender curved beak pointing left (counterclockwise) */}
            <path
              d="M -18 -2 C -26 -5, -31 -4, -36 -1 C -30 0, -25 0, -18 2"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
            {/* Head & swept crest feather */}
            <circle cx="-15" cy="-1" r="2.6" fill="currentColor" stroke="none" />
            <path d="M -14 -3 C -9 -10, -2 -11, 5 -8" strokeWidth="1.5" strokeLinecap="round" />
            {/* Sleek body & outstretched geometric wings */}
            <path
              d="M -13 1 C -6 3, 4 3, 14 1 L 26 -3 L 22 2 L 28 5 L 14 4 C 4 6, -6 5, -13 1 Z"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            {/* Upper & lower sweeping wing arcs */}
            <path d="M -4 0 C -1 -12, 8 -14, 15 -10" strokeWidth="1.6" strokeLinecap="round" />
            <path d="M -3 4 C 1 13, 9 14, 16 10" strokeWidth="1.5" strokeLinecap="round" />
          </g>
        ))}

        {/* Tangent-circle / dotted geometric band */}
        <circle cx="0" cy="0" r="108" strokeWidth="1.2" />
        <circle cx="0" cy="0" r="92" strokeWidth="1.6" />
        {DOTS_36.map((deg) => (
          <g key={deg} transform={`rotate(${deg}) translate(0, -100)`}>
            <circle cx="0" cy="0" r="3" strokeWidth="1.1" />
            <circle cx="0" cy="0" r="0.9" fill="currentColor" stroke="none" />
          </g>
        ))}

        {/* Sawtooth geometric band (Văn răng cưa) */}
        <circle cx="0" cy="0" r="80" strokeWidth="1.6" />
        {DOTS_36.map((deg) => (
          <path
            key={deg}
            d="M -4 -80 L 0 -91 L 4 -80"
            strokeWidth="1.1"
            transform={`rotate(${deg})`}
          />
        ))}

        {/* Inner Starburst Medallion — Authentic 14-Ray Đông Sơn Sun */}
        <circle cx="0" cy="0" r="74" strokeWidth="1.8" />
        {SUN_RAYS_14.map((deg) => (
          <g key={deg} transform={`rotate(${deg})`}>
            {/* Tapered sun ray */}
            <path
              d="M -4.2 -20 L 0 -72 L 4.2 -20 Z"
              fill="currentColor"
              fillOpacity="0.22"
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
            {/* Feather V-motif nestled between rays */}
            <path
              d="M 6 -56 L 11 -66 L 16 -56 M 8 -48 L 11 -55 L 14 -48"
              strokeWidth="1.1"
              strokeLinecap="round"
              transform="rotate(12.85)"
            />
          </g>
        ))}

        {/* Center sun boss */}
        <circle cx="0" cy="0" r="20" fill="currentColor" fillOpacity="0.16" strokeWidth="2" />
        <circle cx="0" cy="0" r="11" strokeWidth="1.4" />
        <circle cx="0" cy="0" r="4" fill="currentColor" stroke="none" />
      </g>
    </svg>
  );
}

/* =========================================================================
   4. FOLDING FAN REVEAL — Paper fan unfurling 180° to reveal Grand Fortune
   ========================================================================= */

export interface FoldingFanRevealProps {
  isOpen: boolean;
  children: React.ReactNode;
  className?: string;
}

const FAN_RIB_ANGLES = [-78, -62, -46, -30, -15, 0, 15, 30, 46, 62, 78];

export function FoldingFanReveal({
  isOpen,
  children,
  className,
}: FoldingFanRevealProps) {
  const uid = useId();
  const fanGlowId = `fan-glow-${uid}`;

  return (
    <div className={cn("relative w-full flex flex-col items-center", className)}>
      {/* 180° Animated Vietnamese Paper Folding Fan (Quạt giấy Chàng Sơn) */}
      <div className="relative w-full max-w-[340px] h-[175px] flex items-end justify-center overflow-visible">
        <svg
          viewBox="0 0 320 175"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
          className="w-full h-full overflow-visible"
        >
          {/* Soft golden halo behind opened fan */}
          <motion.circle
            cx="160"
            cy="158"
            r="138"
            fill={`url(#${fanGlowId})`}
            initial={false}
            animate={{
              opacity: isOpen ? 0.5 : 0,
              scale: isOpen ? 1 : 0.4,
            }}
            transition={{ duration: 0.55, ease: "easeOut" }}
            style={{ transformOrigin: "160px 158px" }}
          />
          <defs>
            <radialGradient id={fanGlowId} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#FFB703" stopOpacity="0.8" />
              <stop offset="100%" stopColor="#FFB703" stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* Animated pleated paper fan arch */}
          <motion.g
            initial={false}
            animate={{
              scaleX: isOpen ? 1 : 0.08,
              scaleY: isOpen ? 1 : 0.85,
              opacity: isOpen ? 1 : 0.75,
            }}
            transition={{
              type: "spring",
              stiffness: 240,
              damping: 22,
            }}
            style={{ transformOrigin: "160px 158px" }}
          >
            {/* Outer vermilion paper rim */}
            <path
              d="M 22 158 A 138 138 0 0 1 298 158 L 236 158 A 76 76 0 0 0 84 158 Z"
              fill="#E63946"
              stroke="#231F20"
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
            {/* Inner cream giấy dó paper panel */}
            <path
              d="M 38 158 A 122 122 0 0 1 282 158 L 232 158 A 72 72 0 0 0 88 158 Z"
              fill="#FFFBF0"
              stroke="#FFB703"
              strokeWidth="2.2"
            />
            {/* Decorative gold inner arc */}
            <path
              d="M 54 158 A 106 106 0 0 1 266 158"
              fill="none"
              stroke="#FFB703"
              strokeWidth="1.5"
              strokeDasharray="6 4"
            />
          </motion.g>

          {/* Individual Bamboo Fan Ribs fanning out from pivot */}
          {FAN_RIB_ANGLES.map((angle, idx) => (
            <motion.g
              key={angle}
              initial={false}
              animate={{
                rotate: isOpen ? angle : 0,
              }}
              transition={{
                type: "spring",
                stiffness: 260,
                damping: 22,
                delay: isOpen ? idx * 0.015 : 0,
              }}
              style={{ transformOrigin: "160px 158px" }}
            >
              <line
                x1="160"
                y1="158"
                x2="160"
                y2="24"
                stroke="#8D5524"
                strokeWidth={idx === 0 || idx === FAN_RIB_ANGLES.length - 1 ? 4.2 : 1.7}
                strokeLinecap="round"
              />
            </motion.g>
          ))}

          {/* Pivot Pin (Đinh chốt quạt) + Red Silk Tassel */}
          <circle cx="160" cy="158" r="7" fill="#FFB703" stroke="#231F20" strokeWidth="2.2" />
          <circle cx="160" cy="158" r="2.5" fill="#E63946" />
        </svg>
      </div>

      {/* Grand Fortune Content revealed smoothly once fan opens */}
      <motion.div
        initial={false}
        animate={{
          opacity: isOpen ? 1 : 0,
          y: isOpen ? -24 : 16,
          scale: isOpen ? 1 : 0.92,
        }}
        transition={{
          type: "spring",
          stiffness: 300,
          damping: 24,
          delay: isOpen ? 0.14 : 0,
        }}
        className={cn(
          "relative z-10 w-full rounded-2xl border-2 border-[#231F20] bg-[#FFFBF0] p-4 sm:p-5 text-[#231F20] shadow-festive",
          !isOpen && "pointer-events-none select-none"
        )}
      >
        {children}
      </motion.div>
    </div>
  );
}
