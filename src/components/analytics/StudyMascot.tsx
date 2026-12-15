'use client';

import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  getMascotEvolution,
  isMascotSleepy,
} from '@/lib/engine/srsEngine';

interface StudyMascotProps {
  readiness: number;
  lastStudyAt?: number;
}

export function StudyMascot({ readiness, lastStudyAt }: StudyMascotProps) {
  const evolution = getMascotEvolution(readiness);
  const [isSleepy, setIsSleepy] = useState(false);

  // Chỉ kiểm tra mốc >48h sau khi mount trên client để tránh Hydration mismatch với SSR
  useEffect(() => {
    setIsSleepy(isMascotSleepy(lastStudyAt, Date.now()));
  }, [lastStudyAt]);

  const speechText = isSleepy
    ? '2 ngày chưa ôn rồi, công thức sắp bay màu đó...'
    : evolution.cheerLine;

  return (
    <div
      data-testid="study-mascot"
      className="mt-4 rounded-2xl border-2 border-[#18181B] bg-white p-3.5 shadow-tactile-sm"
    >
      <div className="flex items-center gap-3">
        {/* Tactile Pop Evolving Mascot SVG */}
        <motion.div
          animate={isSleepy ? { y: [0, 2, 0] } : { y: [0, -3, 0] }}
          transition={{
            duration: isSleepy ? 3.2 : 2.4,
            repeat: Infinity,
            ease: 'easeInOut',
          }}
          className="relative h-20 w-20 shrink-0"
        >
          <svg
            viewBox="0 0 96 96"
            className="h-full w-full overflow-visible"
            role="img"
            aria-label={`Linh vật tiến hóa cấp ${evolution.tier}: ${evolution.name}`}
          >
            {/* Tier 3 & 4 Aura Ring */}
            {!isSleepy && evolution.tier >= 3 ? (
              <circle
                cx="48"
                cy="54"
                r="34"
                fill="none"
                stroke={evolution.accentColor}
                strokeWidth="2.5"
                strokeDasharray="6 4"
                opacity="0.7"
              />
            ) : null}

            {/* Tier 3: Wizard Hat */}
            {evolution.tier === 3 ? (
              <g>
                <ellipse
                  cx="48"
                  cy="27"
                  rx="24"
                  ry="5"
                  fill="#7C3AED"
                  stroke="#18181B"
                  strokeWidth="2.5"
                />
                <path
                  d="M34 27 L48 6 L62 27 Z"
                  fill="#8B5CF6"
                  stroke="#18181B"
                  strokeWidth="2.5"
                  strokeLinejoin="round"
                />
                <circle cx="48" cy="18" r="2.5" fill="#FFBE0B" />
              </g>
            ) : null}

            {/* Tier 4: Golden Crown & Sparkles */}
            {evolution.tier === 4 ? (
              <g>
                <path
                  d="M31 27 L34 11 L43 20 L48 8 L53 20 L62 11 L65 27 Z"
                  fill="#FFBE0B"
                  stroke="#18181B"
                  strokeWidth="2.5"
                  strokeLinejoin="round"
                />
                <path
                  d="M14 28 L17 22 L20 28 L26 31 L20 34 L17 40 L14 34 L8 31 Z"
                  fill="#FFBE0B"
                />
                <path
                  d="M78 24 L80 20 L82 24 L86 26 L82 28 L80 32 L78 28 L74 26 Z"
                  fill="#F43F5E"
                />
              </g>
            ) : null}

            {/* Base Tactile Mascot Body */}
            <rect
              x="22"
              y="26"
              width="52"
              height="52"
              rx="22"
              fill="#FFFDF7"
              stroke="#18181B"
              strokeWidth="3"
            />
            <rect
              x="28"
              y="32"
              width="40"
              height="40"
              rx="16"
              fill={isSleepy ? '#F4F4F5' : '#EFF6FF'}
            />

            {/* Tier 1: Tiny Sprout Antenna */}
            {evolution.tier === 1 ? (
              <g>
                <line
                  x1="48"
                  y1="26"
                  x2="48"
                  y2="16"
                  stroke="#18181B"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
                <circle
                  cx="48"
                  cy="14"
                  r="4"
                  fill="#10B981"
                  stroke="#18181B"
                  strokeWidth="2"
                />
              </g>
            ) : null}

            {/* Tier 2: Focused Headband */}
            {evolution.tier === 2 ? (
              <g>
                <rect
                  x="21"
                  y="32"
                  width="54"
                  height="9"
                  rx="4"
                  fill="#F43F5E"
                  stroke="#18181B"
                  strokeWidth="2.5"
                />
                <path
                  d="M74 35 L85 31 L82 39 Z"
                  fill="#F43F5E"
                  stroke="#18181B"
                  strokeWidth="2"
                  strokeLinejoin="round"
                />
              </g>
            ) : null}

            {/* Eyes & Expression */}
            {isSleepy ? (
              <g>
                <path
                  d="M34 52 Q38 56 42 52"
                  fill="none"
                  stroke="#18181B"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
                <path
                  d="M54 52 Q58 56 62 52"
                  fill="none"
                  stroke="#18181B"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
                <circle cx="48" cy="61" r="2.5" fill="#52525B" />
                <text
                  x="67"
                  y="24"
                  fontSize="11"
                  fontWeight="900"
                  fill="#2563EB"
                  fontFamily="monospace"
                >
                  Zzz
                </text>
              </g>
            ) : (
              <g>
                <ellipse cx="38" cy="51" rx="3.8" ry="4.5" fill="#18181B" />
                <ellipse cx="58" cy="51" rx="3.8" ry="4.5" fill="#18181B" />
                <circle cx="36.8" cy="49.3" r="1.3" fill="#FFFFFF" />
                <circle cx="56.8" cy="49.3" r="1.3" fill="#FFFFFF" />
                <circle cx="32" cy="57" r="3" fill="#FDA4AF" opacity="0.7" />
                <circle cx="64" cy="57" r="3" fill="#FDA4AF" opacity="0.7" />
                <path
                  d="M42 60 Q48 66 54 60"
                  fill="none"
                  stroke="#18181B"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
              </g>
            )}
          </svg>
        </motion.div>

        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              data-testid="mascot-stage-name"
              className={`rounded-full border border-[#18181B] px-2 py-0.5 text-[10px] font-black uppercase ${evolution.badgeBg} ${evolution.badgeText}`}
            >
              Cấp {evolution.tier} · {evolution.name}
            </span>
            {isSleepy ? (
              <span
                data-testid="mascot-sleepy-badge"
                className="rounded-full border border-[#18181B] bg-[#FFE4E6] px-2 py-0.5 text-[10px] font-black text-[#BE123C]"
              >
                Ngủ gật
              </span>
            ) : null}
          </div>

          <div className="text-[10px] font-bold text-[#71717A]">
            {evolution.subtitle}
          </div>

          <p
            data-testid="mascot-speech"
            className="rounded-xl border border-[#E4E4E7] bg-[#FFFDF7] px-2.5 py-1.5 text-[11px] font-semibold leading-snug text-[#18181B]"
          >
            {speechText}
          </p>
        </div>
      </div>
    </div>
  );
}
