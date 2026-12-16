'use client';

import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Sparkles } from 'lucide-react';
import { PET_RARITY_META, type PetDefinition } from '@/data/pets';
import { soundEngine } from '@/lib/audio/soundEngine';

interface PetAvatarStageProps {
  pet: PetDefinition;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  celebrating?: boolean;
  interactive?: boolean;
  onInteract?: () => void;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<PetAvatarStageProps['size']>, string> = {
  sm: 'h-20 w-20',
  md: 'h-28 w-28 sm:h-32 sm:w-32',
  lg: 'h-40 w-40 sm:h-48 sm:w-48',
  xl: 'h-48 w-48 sm:h-56 sm:w-56',
};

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

export function PetAvatarStage({
  pet,
  size = 'md',
  celebrating = false,
  interactive = false,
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
        y: [0, -18, 0, -12, 0],
        rotate: [0, -5, 5, -3, 0],
        scale: [1, 1.07, 1, 1.04, 1],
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

      {celebrating ? (
        <motion.div
          aria-hidden="true"
          animate={{ opacity: [0.3, 0.85, 0.3], scale: [0.92, 1.12, 0.92] }}
          transition={{ duration: 1.2, repeat: Infinity, ease: 'easeInOut' }}
          style={{ backgroundColor: `${meta.hex}33` }}
          className="pointer-events-none absolute inset-0 rounded-full blur-2xl"
        />
      ) : null}

      {/* Sprite Image */}
      <motion.div
        key={tapCount}
        initial={tapCount > 0 ? { scale: 0.88, y: -12 } : false}
        animate={{ scale: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 420, damping: 18 }}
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
