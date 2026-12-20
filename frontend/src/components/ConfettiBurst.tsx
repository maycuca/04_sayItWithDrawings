import { useEffect } from 'react';
import confetti from 'canvas-confetti';

interface ConfettiBurstProps {
  trigger: number | string | boolean;
  variant?: 'turn' | 'winner';
}

export function ConfettiBurst({ trigger, variant = 'turn' }: ConfettiBurstProps) {
  useEffect(() => {
    if (!trigger) return;
    if (typeof window === 'undefined' || typeof HTMLCanvasElement === 'undefined') return;

    const colors = ['#FF8A00', '#00B4D8', '#FF5A5F', '#22C55E', '#FACC15', '#A855F7'];

    try {
      if (variant === 'winner') {
        void confetti({
          particleCount: 90,
          spread: 80,
          origin: { y: 0.6 },
          colors,
        });
        const t1 = window.setTimeout(() => {
          void confetti({
            particleCount: 60,
            angle: 60,
            spread: 65,
            origin: { x: 0.1, y: 0.65 },
            colors,
          });
          void confetti({
            particleCount: 60,
            angle: 120,
            spread: 65,
            origin: { x: 0.9, y: 0.65 },
            colors,
          });
        }, 300);

        return () => window.clearTimeout(t1);
      }

      void confetti({
        particleCount: 65,
        spread: 70,
        origin: { y: 0.55 },
        colors,
      });
    } catch {
      // Ignore in headless/jsdom environments without full canvas context
    }
  }, [trigger, variant]);

  return null;
}
