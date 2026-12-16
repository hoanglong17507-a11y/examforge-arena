import confetti from 'canvas-confetti';

export function launchPetCelebrationConfetti(accentHex: string): () => void {
  const palette = [accentHex, '#FFBE0B', '#10B981', '#FFFFFF'];

  void confetti({
    particleCount: 80,
    spread: 75,
    colors: palette,
    origin: { y: 0.58 },
  });

  const timer = window.setTimeout(() => {
    void confetti({
      particleCount: 45,
      angle: 60,
      spread: 55,
      colors: palette,
      origin: { x: 0.1, y: 0.65 },
    });
    void confetti({
      particleCount: 45,
      angle: 120,
      spread: 55,
      colors: palette,
      origin: { x: 0.9, y: 0.65 },
    });
  }, 260);

  return () => window.clearTimeout(timer);
}
