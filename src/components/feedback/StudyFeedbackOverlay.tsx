'use client';

import React, { useCallback, useRef } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Flame } from 'lucide-react';
import {
  useStudyFeedbackActions,
  useStudyFeedbackState,
  type XpFlightEvent,
} from '@/components/feedback/StudyFeedbackContext';

const XpFlightParticle = React.memo(function XpFlightParticle({
  flight,
  reducedMotion,
  onDone,
}: {
  flight: XpFlightEvent;
  reducedMotion: boolean;
  onDone: (id: number) => void;
}) {
  const finishedRef = useRef(false);
  const dx = flight.targetX - flight.startX;
  const dy = flight.targetY - flight.startY;
  const midY = Math.min(dy * 0.25 - 28, -24);

  const handleComplete = () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    onDone(flight.id);
  };

  return (
    <div
      style={{
        left: `${flight.startX}px`,
        top: `${flight.startY}px`,
      }}
      className="fixed -translate-x-1/2 -translate-y-1/2"
    >
      <motion.div
        data-testid="xp-flight-particle"
        initial={
          reducedMotion
            ? { opacity: 0, scale: 0.9 }
            : { x: 0, y: 12, scale: 0.55, opacity: 0 }
        }
        animate={
          reducedMotion
            ? { opacity: [0, 1, 1, 0], scale: [0.9, 1.08, 1.05, 0.95] }
            : {
                x: [0, 0, 0, dx * 0.45, dx],
                y: [12, -10, -18, midY, dy],
                scale: [0.55, 1.32, 1.24, 0.72, 0.28],
                opacity: [0, 1, 1, 0.96, 0.15],
              }
        }
        transition={
          reducedMotion
            ? { duration: 0.5, times: [0, 0.2, 0.75, 1], ease: 'easeOut' }
            : {
                duration: 0.72,
                times: [0, 0.16, 0.42, 0.74, 1],
                ease: [0.22, 1, 0.36, 1],
              }
        }
        onAnimationComplete={handleComplete}
        style={{
          boxShadow: '0 6px 0 #18181B, 0 0 28px rgba(250, 204, 21, 0.78)',
        }}
        className="inline-flex items-center gap-2 whitespace-nowrap rounded-full border-[3px] border-[#18181B] bg-gradient-to-b from-[#FEF08A] via-[#FACC15] to-[#F59E0B] px-5 py-2.5 text-xl font-black tracking-tight text-[#18181B] sm:px-6 sm:py-3 sm:text-2xl"
      >
        <Flame className="h-6 w-6 shrink-0 fill-[#EA580C] text-[#18181B] sm:h-7 sm:w-7" />
        <span className="font-mono leading-none [text-shadow:0_1px_0_rgba(255,255,255,0.7)]">
          {flight.label ?? `+${flight.xpEarned.toLocaleString('vi-VN')} XP`}
        </span>
      </motion.div>
    </div>
  );
});

export function StudyFeedbackOverlay() {
  const { xpFlights, activeFlash } = useStudyFeedbackState();
  const { notifyXpBadgeLanded, removeXpFlight, clearActiveFlash } =
    useStudyFeedbackActions();
  const prefersReducedMotion = Boolean(useReducedMotion());

  const handleFlightDone = useCallback(
    (id: number) => {
      notifyXpBadgeLanded();
      removeXpFlight(id);
    },
    [notifyXpBadgeLanded, removeXpFlight]
  );

  if (!activeFlash && xpFlights.length === 0) {
    return null;
  }

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[70] overflow-hidden"
    >
      {activeFlash ? (
        activeFlash.kind === 'correct' ? (
          <motion.div
            key={`correct-${activeFlash.id}`}
            data-testid="correct-screen-flash"
            initial={{ opacity: 0 }}
            animate={{ opacity: [0, 1, 0] }}
            transition={{
              duration: 0.26,
              times: [0, 0.35, 1],
              ease: 'easeOut',
            }}
            onAnimationComplete={() => clearActiveFlash(activeFlash.id)}
            style={{
              boxShadow: 'inset 0 0 90px rgba(16, 185, 129, 0.32)',
              backgroundColor: 'rgba(16, 185, 129, 0.06)',
            }}
            className="fixed inset-0"
          />
        ) : (
          <motion.div
            key={`wrong-${activeFlash.id}`}
            data-testid="wrong-screen-flash"
            initial={{ opacity: 0 }}
            animate={{ opacity: [0, 1, 0] }}
            transition={{
              duration: 0.32,
              times: [0, 0.28, 1],
              ease: 'easeOut',
            }}
            onAnimationComplete={() => clearActiveFlash(activeFlash.id)}
            style={{
              boxShadow: 'inset 0 0 100px rgba(244, 63, 94, 0.44)',
              backgroundColor: 'rgba(244, 63, 94, 0.08)',
            }}
            className="fixed inset-0"
          />
        )
      ) : null}

      {xpFlights.map((flight) => (
        <XpFlightParticle
          key={flight.id}
          flight={flight}
          reducedMotion={prefersReducedMotion}
          onDone={handleFlightDone}
        />
      ))}
    </div>
  );
}
