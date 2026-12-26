'use client';

import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Heart, Sparkles, Star } from 'lucide-react';
import { PET_RARITY_META, type PetDefinition } from '@/data/pets';
import type { BondTierIndex } from '@/lib/engine/petDepth';
import { soundEngine } from '@/lib/audio/soundEngine';

interface PetAvatarStageProps {
  pet: PetDefinition;
  size?: 'sm' | 'md' | 'hero' | 'lg' | 'xl';
  celebrating?: boolean;
  interactive?: boolean;
  bondTier?: BondTierIndex;
  isFocusing?: boolean;
  isSleepy?: boolean;
  patPulseKey?: number;
  onInteract?: () => void;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<PetAvatarStageProps['size']>, string> = {
  sm: 'h-20 w-20',
  md: 'h-28 w-28 sm:h-32 sm:w-32',
  hero: 'h-32 w-32 sm:h-40 sm:w-40',
  lg: 'h-40 w-40 sm:h-48 sm:w-48',
  xl: 'h-48 w-48 sm:h-56 sm:w-56',
};

const SOULMATE_HEARTS = [
  { top: '8%', left: '8%', delay: 0 },
  { top: '12%', right: '8%', delay: 0.7 },
  { bottom: '12%', right: '10%', delay: 1.4 },
];

const PAT_HEART_VECTORS = [
  { x: -24, y: -48, delay: 0 },
  { x: 0, y: -62, delay: 0.08 },
  { x: 26, y: -46, delay: 0.14 },
];

const EPIC_PARTICLES = [
  { top: '10%', left: '12%', delay: 0 },
  { top: '16%', right: '10%', delay: 0.45 },
  { bottom: '18%', left: '14%', delay: 0.9 },
  { bottom: '12%', right: '16%', delay: 1.35 },
];

const LEGENDARY_PARTICLES = [
  { top: '6%', left: '22%', delay: 0 },
  { top: '14%', right: '14%', delay: 0.3 },
  { top: '46%', left: '6%', delay: 0.6 },
  { top: '48%', right: '6%', delay: 0.9 },
  { bottom: '14%', left: '18%', delay: 1.2 },
  { bottom: '10%', right: '20%', delay: 1.5 },
];

const CELEBRATE_STARS = [
  { x: -58, y: -62, delay: 0 },
  { x: 58, y: -56, delay: 0.14 },
  { x: -72, y: 12, delay: 0.28 },
  { x: 72, y: 18, delay: 0.42 },
  { x: -42, y: 66, delay: 0.56 },
  { x: 46, y: 62, delay: 0.7 },
];

const TAP_BURST_VECTORS = [
  { x: -44, y: -42 },
  { x: 44, y: -42 },
  { x: -48, y: 26 },
  { x: 48, y: 26 },
];

export function PetAvatarStage({
  pet,
  size = 'md',
  celebrating = false,
  interactive = false,
  bondTier = 0,
  isFocusing = false,
  isSleepy = false,
  patPulseKey = 0,
  onInteract,
  className = '',
}: PetAvatarStageProps) {
  const [tapCount, setTapCount] = useState(0);
  const meta = PET_RARITY_META[pet.rarity];

  const handleClick = () => {
    if (!interactive) return;
    soundEngine.playClick();
    setTapCount((c) => c + 1);
    onInteract?.();
  };

  const idleAnimate = celebrating
    ? {
        y: [0, -22, 0, -13, 0],
        rotate: [0, -8, 8, -4, 4, 0],
        scaleX: [1, 0.94, 1.07, 0.96, 1.03, 1],
        scaleY: [1, 1.08, 0.94, 1.05, 0.98, 1],
      }
    : pet.rarity === 'common'
      ? {
          y: [0, -4, 0],
          scaleY: [1, 1.03, 1],
        }
      : pet.rarity === 'rare'
        ? {
            y: [0, -8, 0],
            scale: [1, 1.015, 1],
          }
        : pet.rarity === 'epic'
          ? {
              y: [0, -10, 0],
              rotate: [-1.5, 1.5, -1.5],
            }
          : {
              y: [0, -11, 0],
              scale: [1, 1.03, 1],
            };

  const idleDuration = celebrating
    ? 1.15
    : pet.rarity === 'common'
      ? 2.4
      : pet.rarity === 'rare'
        ? 3.0
        : pet.rarity === 'epic'
          ? 2.8
          : 2.6;

  return (
    <div
      onClick={handleClick}
      role={interactive ? 'button' : undefined}
      tabIndex={interactive ? 0 : undefined}
      onKeyDown={
        interactive
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                handleClick();
              }
            }
          : undefined
      }
      aria-label={interactive ? `Tương tác với ${pet.name}` : pet.name}
      className={`relative inline-flex select-none items-center justify-center ${SIZE_CLASSES[size]} ${
        interactive ? 'cursor-pointer' : ''
      } ${className}`}
    >
      {/* Aura rings by tier */}
      {pet.rarity === 'rare' ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-3 rounded-full bg-[#3B82F6]/20 blur-xl"
        />
      ) : null}

      {pet.rarity === 'epic' ? (
        <>
          <motion.div
            aria-hidden="true"
            animate={{ opacity: [0.35, 0.7, 0.35], scale: [0.95, 1.06, 0.95] }}
            transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
            className="pointer-events-none absolute inset-2 rounded-full bg-[#A855F7]/25 blur-xl"
          />
          {EPIC_PARTICLES.map((pos, idx) => (
            <motion.span
              key={idx}
              aria-hidden="true"
              style={pos}
              animate={{ opacity: [0.2, 1, 0.2], scale: [0.6, 1.2, 0.6] }}
              transition={{
                duration: 1.8,
                delay: pos.delay,
                repeat: Infinity,
                ease: 'easeInOut',
              }}
              className="pointer-events-none absolute h-2 w-2 rounded-full bg-[#E9D5FF] shadow-[0_0_8px_#A855F7]"
            />
          ))}
        </>
      ) : null}

      {pet.rarity === 'legendary' ? (
        <>
          <motion.div
            aria-hidden="true"
            animate={{ rotate: 360 }}
            transition={{ duration: 16, repeat: Infinity, ease: 'linear' }}
            className="pointer-events-none absolute inset-1 rounded-full border-2 border-dashed border-[#F59E0B]/55"
          />
          <motion.div
            aria-hidden="true"
            animate={{
              opacity: celebrating ? [0.5, 0.95, 0.5] : [0.4, 0.75, 0.4],
              scale: [0.95, 1.08, 0.95],
            }}
            transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
            className="pointer-events-none absolute inset-2 rounded-full bg-[#F59E0B]/30 blur-xl"
          />
          {LEGENDARY_PARTICLES.map((pos, idx) => (
            <motion.span
              key={idx}
              aria-hidden="true"
              style={pos}
              animate={{
                opacity: [0.25, 1, 0.25],
                scale: [0.7, 1.3, 0.7],
                rotate: [0, 45, 0],
              }}
              transition={{
                duration: 1.6,
                delay: pos.delay,
                repeat: Infinity,
                ease: 'easeInOut',
              }}
              className="pointer-events-none absolute text-[#FDE047]"
            >
              <Sparkles className="h-3 w-3" />
            </motion.span>
          ))}
        </>
      ) : null}

      {/* Celebration Shockwave Ring & Floating Stars */}
      {celebrating ? (
        <>
          <motion.div
            aria-hidden="true"
            animate={{ opacity: [0.3, 0.85, 0.3], scale: [0.92, 1.14, 0.92] }}
            transition={{ duration: 1.2, repeat: Infinity, ease: 'easeInOut' }}
            style={{ backgroundColor: `${meta.hex}36` }}
            className="pointer-events-none absolute inset-0 rounded-full blur-2xl"
          />
          <motion.div
            aria-hidden="true"
            animate={{ scale: [0.65, 1.45], opacity: [0.8, 0] }}
            transition={{ duration: 1.35, repeat: Infinity, ease: 'easeOut' }}
            style={{ borderColor: meta.hex }}
            className="pointer-events-none absolute inset-2 rounded-full border-2"
          />
          {CELEBRATE_STARS.map((vec, idx) => (
            <motion.span
              key={idx}
              aria-hidden="true"
              animate={{
                x: [0, vec.x],
                y: [0, vec.y],
                opacity: [0, 1, 0],
                scale: [0.4, 1.15, 0.5],
                rotate: [0, 90],
              }}
              transition={{
                duration: 1.4,
                delay: vec.delay,
                repeat: Infinity,
                ease: 'easeOut',
              }}
              className="pointer-events-none absolute z-20 text-[#FDE047]"
            >
              <Star className="h-3.5 w-3.5 fill-current" />
            </motion.span>
          ))}
        </>
      ) : null}

      {/* Soulmate (Tri Kỷ A+) Ambient Hearts */}
      {bondTier >= 3 && !isSleepy ? (
        <>
          <motion.div
            aria-hidden="true"
            animate={{ opacity: [0.2, 0.45, 0.2], scale: [0.95, 1.05, 0.95] }}
            transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
            className="pointer-events-none absolute inset-0 rounded-full bg-[#FB7185]/18 blur-xl"
          />
          {SOULMATE_HEARTS.map((pos, idx) => (
            <motion.span
              key={`soul-${idx}`}
              aria-hidden="true"
              style={pos}
              animate={{
                y: [0, -8, 0],
                opacity: [0.35, 1, 0.35],
                scale: [0.8, 1.15, 0.8],
              }}
              transition={{
                duration: 2.2,
                delay: pos.delay,
                repeat: Infinity,
                ease: 'easeInOut',
              }}
              className="pointer-events-none absolute z-20 text-[#FB7185]"
            >
              <Heart className="h-3.5 w-3.5 fill-current drop-shadow-[0_0_6px_rgba(251,113,133,0.75)]" />
            </motion.span>
          ))}
        </>
      ) : null}

      {/* Focus / Sleepy Corner Status Pill */}
      {isFocusing ? (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -top-1 right-0 z-30 rounded-full border border-white/30 bg-[#2563EB] px-1.5 py-0.5 text-xs shadow-md"
        >
          🎧
        </span>
      ) : isSleepy ? (
        <motion.span
          aria-hidden="true"
          animate={{ y: [0, -5, 0], opacity: [0.7, 1, 0.7] }}
          transition={{ duration: 2.1, repeat: Infinity, ease: 'easeInOut' }}
          className="pointer-events-none absolute -top-1 right-0 z-30 rounded-full border border-[#18181B] bg-[#FEF3C7] px-2 py-0.5 text-[10px] font-black text-[#92400E] shadow-sm"
        >
          Zzz
        </motion.span>
      ) : null}

      {/* Pat Heart Burst */}
      {patPulseKey > 0 ? (
        <div
          key={`pat-${patPulseKey}`}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center"
        >
          {PAT_HEART_VECTORS.map((vec, idx) => (
            <motion.span
              key={idx}
              initial={{ x: 0, y: 0, opacity: 1, scale: 0.6 }}
              animate={{ x: vec.x, y: vec.y, opacity: 0, scale: 1.3 }}
              transition={{
                duration: 0.68,
                delay: vec.delay,
                ease: 'easeOut',
              }}
              className="absolute text-[#FB7185]"
            >
              <Heart className="h-4 w-4 fill-current" />
            </motion.span>
          ))}
        </div>
      ) : null}

      {/* Interactive Tap Star Burst */}
      {tapCount > 0 ? (
        <div
          key={`burst-${tapCount}`}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center"
        >
          {TAP_BURST_VECTORS.map((vec, idx) => (
            <motion.span
              key={idx}
              initial={{ x: 0, y: 0, opacity: 1, scale: 0.6 }}
              animate={{ x: vec.x, y: vec.y, opacity: 0, scale: 1.25 }}
              transition={{ duration: 0.5, ease: 'easeOut' }}
              className="absolute text-[#FDE047]"
            >
              <Sparkles className="h-3.5 w-3.5" />
            </motion.span>
          ))}
        </div>
      ) : null}

      {/* Sprite Image */}
      <motion.div
        key={tapCount}
        initial={tapCount > 0 ? { scale: 0.86, y: -14 } : false}
        animate={{ scale: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 420, damping: 16 }}
        className="relative z-10 h-full w-full"
      >
        <motion.img
          src={pet.image}
          alt={pet.name}
          width={512}
          height={512}
          loading="eager"
          draggable={false}
          animate={idleAnimate}
          transition={{
            duration: idleDuration,
            repeat: Infinity,
            ease: 'easeInOut',
          }}
          style={{ filter: meta.glowStyle }}
          className="h-full w-full object-contain"
        />
      </motion.div>
    </div>
  );
}
