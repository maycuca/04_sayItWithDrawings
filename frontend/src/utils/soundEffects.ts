// Web Audio API synthesized party-game sound effects (zero external assets)

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;

  if (!audioCtx) {
    try {
      audioCtx = new Ctor();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(
  ctx: AudioContext,
  freq: number,
  startOffset: number,
  duration: number,
  type: OscillatorType = 'triangle',
  gainPeak = 0.16,
  slideToFreq?: number
): void {
  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (slideToFreq !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(slideToFreq, now + duration);
  }

  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(gainPeak, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + duration + 0.02);
}

/** Cheerful rising pop when a player joins the lobby */
export function playPlayerJoinSound(enabled: boolean): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  playTone(ctx, 440, 0, 0.12, 'sine', 0.16, 740);
  playTone(ctx, 880, 0.08, 0.1, 'triangle', 0.1);
}

/** Bright short chime when a turn starts */
export function playTurnStartSound(enabled: boolean): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  playTone(ctx, 523.25, 0, 0.13, 'triangle', 0.16); // C5
  playTone(ctx, 659.25, 0.11, 0.18, 'triangle', 0.18); // E5
}

/** Soft suspense tick-tock in last 5 seconds */
export function playUrgentTickSound(enabled: boolean, remainingSeconds: number): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  const pitch = remainingSeconds % 2 === 0 ? 780 : 640;
  playTone(ctx, pitch, 0, 0.075, 'sine', 0.12);
}

/** Joyful celebratory major chord arpeggio on "¡Adivinaron!" */
export function playGuessedSound(enabled: boolean): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  const notes = [523.25, 659.25, 783.99, 1046.5]; // C5 E5 G5 C6
  notes.forEach((freq, i) => {
    playTone(ctx, freq, i * 0.07, 0.28, 'triangle', 0.17);
  });
}

/** Friendly descending "wah-wah" when time runs out */
export function playTimeoutSound(enabled: boolean): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  playTone(ctx, 440, 0, 0.22, 'sawtooth', 0.08, 392);
  playTone(ctx, 370, 0.24, 0.32, 'sawtooth', 0.08, 293.66);
}

/** Festive short winner fanfare on GAME_OVER */
export function playWinnerFanfareSound(enabled: boolean): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  const melody: Array<[number, number, number]> = [
    [523.25, 0.0, 0.14], // C5
    [659.25, 0.14, 0.14], // E5
    [783.99, 0.28, 0.14], // G5
    [1046.5, 0.44, 0.42], // C6
    [783.99, 0.44, 0.42], // harmony G5
  ];
  melody.forEach(([freq, offset, dur]) => {
    playTone(ctx, freq, offset, dur, 'triangle', 0.16);
  });
}
