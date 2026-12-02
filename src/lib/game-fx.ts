/**
 * Lightweight Web Audio game sound effects & Player XP/Rank system.
 * Zero external audio files needed — synthesized cleanly on user interaction.
 */

export interface PlayerRank {
  level: number;
  title: string;
  xpInLevel: number;
  xpForNext: number;
  progressPct: number;
}

const RANK_TITLES = [
  "Gecko Hatchling",
  "Pool Scout",
  "Chart Watcher",
  "Tail Hunter",
  "Liquidity Ninja",
  "Solana Strategist",
  "Long-Tail Legend",
];

export function getRankFromXp(totalXp: number): PlayerRank {
  const safeXp = Math.max(0, Math.floor(totalXp));
  const xpPerLevel = 600;
  const level = Math.floor(safeXp / xpPerLevel) + 1;
  const xpInLevel = safeXp % xpPerLevel;
  const title = RANK_TITLES[Math.min(level - 1, RANK_TITLES.length - 1)];
  return {
    level,
    title,
    xpInLevel,
    xpForNext: xpPerLevel,
    progressPct: Math.min(100, Math.round((xpInLevel / xpPerLevel) * 100)),
  };
}

function getAudioCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctx) return null;
  try {
    return new Ctx();
  } catch {
    return null;
  }
}

function playTone(
  ctx: AudioContext,
  freq: number,
  startOffset: number,
  duration: number,
  type: OscillatorType = "sine",
  gainPeak = 0.08
) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ctx.currentTime + startOffset);
  gain.gain.setValueAtTime(0.0001, ctx.currentTime + startOffset);
  gain.gain.exponentialRampToValueAtTime(
    gainPeak,
    ctx.currentTime + startOffset + 0.02
  );
  gain.gain.exponentialRampToValueAtTime(
    0.0001,
    ctx.currentTime + startOffset + duration
  );
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(ctx.currentTime + startOffset);
  osc.stop(ctx.currentTime + startOffset + duration + 0.02);
}

export function playGameSound(
  kind: "correct" | "wrong" | "victory" | "click",
  muted: boolean
) {
  if (muted) return;
  const ctx = getAudioCtx();
  if (!ctx) return;

  if (kind === "click") {
    playTone(ctx, 520, 0, 0.06, "triangle", 0.04);
  } else if (kind === "correct") {
    // Bright joyful Duolingo-style two-note chime
    playTone(ctx, 587.33, 0, 0.14, "triangle", 0.09); // D5
    playTone(ctx, 880, 0.09, 0.24, "triangle", 0.1); // A5
  } else if (kind === "wrong") {
    // Gentle low two-note thud
    playTone(ctx, 260, 0, 0.14, "sine", 0.07);
    playTone(ctx, 196, 0.1, 0.22, "sine", 0.07);
  } else if (kind === "victory") {
    // Crisp celebratory arpeggio
    playTone(ctx, 523.25, 0, 0.15, "triangle", 0.09); // C5
    playTone(ctx, 659.25, 0.1, 0.15, "triangle", 0.09); // E5
    playTone(ctx, 783.99, 0.2, 0.18, "triangle", 0.1); // G5
    playTone(ctx, 1046.5, 0.32, 0.35, "triangle", 0.11); // C6
  }
}
