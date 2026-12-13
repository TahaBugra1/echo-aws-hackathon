import { clamp01 } from '../audio/audioMath';
import type { RawFrame } from '../audio/features';
import type { ArchetypeId } from '../types';

/**
 * Controlled tour through all five archetypes in feminine and masculine forms
 * (plus one androgynous form). Each entry is a synthetic voice profile that is
 * analysed by the real classifier; nothing selects the archetype directly.
 */
export interface ShowcaseEntry { readonly archetype: ArchetypeId; readonly pitch: number }
export const SHOWCASE: readonly ShowcaseEntry[] = [
  { archetype: 'kozmik', pitch: 218 }, { archetype: 'kozmik', pitch: 118 },
  { archetype: 'gelgit', pitch: 214 }, { archetype: 'gelgit', pitch: 112 },
  { archetype: 'firtina', pitch: 222 }, { archetype: 'firtina', pitch: 108 },
  { archetype: 'yanki', pitch: 210 }, { archetype: 'yanki', pitch: 120 },
  { archetype: 'kivilcim', pitch: 226 }, { archetype: 'kivilcim', pitch: 116 },
  { archetype: 'kozmik', pitch: 162 },
];
export const SHOWCASE_SEGMENT = 5.5;
export const SHOWCASE_EMERGENCE = 1.6;
export const SHOWCASE_DURATION = SHOWCASE.length * SHOWCASE_SEGMENT;
export const SHOWCASE_ANALYSIS_LIMIT = 24;

export function showcaseNonce(index: number): number {
  return (0xa5c0de00 + index * 7919) >>> 0;
}

function set(out: RawFrame, level: number, low: number, mid: number, high: number, centroid: number, pitch: number): RawFrame {
  out.level = clamp01(level); out.low = clamp01(low); out.mid = clamp01(mid); out.high = clamp01(high);
  out.centroid = clamp01(centroid); out.pitch = pitch;
  return out;
}

/** Synthetic voice for a showcase entry at local time t (seconds). */
export function showcaseRaw(entry: ShowcaseEntry, t: number, out: RawFrame): RawFrame {
  const s = Math.sin, tau = Math.PI * 2;
  const pitch = entry.pitch * (1 + 0.05 * s(t * 1.9));
  switch (entry.archetype) {
    case 'kozmik':
      return set(out, 0.42 + 0.05 * s(t * 2.1), 0.28, 0.46, 0.48, 0.78, pitch);
    case 'gelgit':
      return set(out, 0.3 + 0.03 * s(t * 0.9), 0.64, 0.45, 0.1, 0.24, pitch);
    case 'firtina': {
      const phase = t % 0.7;
      const accent = clamp01(phase / 0.03) * Math.exp(-phase / 0.22);
      return set(out, 0.66 + 0.08 * s(t * 2.7) + 0.34 * accent, 0.85, 0.55, 0.2, 0.36, pitch);
    }
    case 'yanki': {
      const beat = Math.pow(Math.max(0, s(t * tau * 2.2)), 3);
      return set(out, 0.24 + 0.42 * beat, 0.42, 0.62, 0.2, 0.44, pitch);
    }
    case 'kivilcim': {
      const cycle = t % 1.5;
      let burst = 0;
      for (let k = 0; k < 4; k++) {
        const at = k * 0.2;
        if (cycle >= at) burst = Math.max(burst, clamp01((cycle - at) / 0.015) * Math.exp(-(cycle - at) / 0.12));
      }
      return set(out, 0.62 * burst, 0.3, 0.42, 0.5, 0.66, pitch);
    }
  }
}
