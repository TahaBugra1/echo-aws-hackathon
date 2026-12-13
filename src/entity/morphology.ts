import { approach, clamp01, clampDelta } from '../audio/audioMath';
import type { AudioFeatures, Morphology } from '../types';

type Smoothed = 'energy' | 'mass' | 'spread' | 'curl' | 'reach' | 'branching' | 'shimmer' | 'deform';

/** Attack/release seconds per parameter. Body mass and reach change slowly; fine detail reacts fast. */
export const MORPH_TIMING: Record<Smoothed, readonly [number, number]> = {
  energy: [0.08, 0.5],
  mass: [0.22, 0.95],
  spread: [0.35, 1.2],
  curl: [0.25, 0.9],
  reach: [0.5, 1.7],
  branching: [0.2, 1.5],
  shimmer: [0.06, 0.45],
  deform: [0.12, 0.6],
};
export const SWAY_TIMING = [0.7, 1.6] as const;
export const PULSE_DECAY = 0.55;

export function restingMorph(): Morphology {
  return { energy: 0, mass: 0, spread: 0, curl: 0, sway: 0, reach: 0, branching: 0, shimmer: 0, pulse: 0, deform: 0, flow: 0 };
}

/**
 * Converts calibrated features into live body parameters. Each band drives a
 * different physical property, so different sounds reshape the silhouette in
 * different ways rather than only scaling brightness.
 */
export class MorphologyEngine {
  readonly morph = restingMorph();
  private reference = 0.5;

  /** The identity's own spectral centroid: brighter or darker sounds swing the body around it. */
  setReference(centroid: number): void {
    this.reference = Number.isFinite(centroid) ? clamp01(centroid) : 0.5;
  }

  reset(): void {
    Object.assign(this.morph, restingMorph());
    this.reference = 0.5;
  }

  step(f: AudioFeatures, deltaSeconds: number, reducedMotion = false): Morphology {
    const dt = clampDelta(deltaSeconds), m = this.morph;
    const go = (key: Smoothed, target: number) => {
      const [attack, release] = MORPH_TIMING[key];
      m[key] = approach(m[key], clamp01(target), dt, attack, release);
    };
    go('energy', f.level);
    go('mass', f.low * 1.1);
    go('spread', f.low * 0.65 + f.sustain * 0.45);
    go('curl', f.mid * 1.1);
    go('reach', f.sustain * 0.6 + f.level * 0.45);
    go('branching', f.high * 1.2);
    go('shimmer', f.high * 0.75 + f.transient * 0.4);
    go('deform', f.mid * 0.5 + f.transient * 0.65);
    const presence = clamp01(f.level * 3);
    const sway = Math.max(-1, Math.min(1, (f.centroid - this.reference) * 3.2)) * presence;
    m.sway = Math.max(-1, Math.min(1, approach(m.sway, sway, dt, SWAY_TIMING[0], SWAY_TIMING[1])));
    m.pulse = f.transient > m.pulse ? clamp01(f.transient) : m.pulse * Math.exp(-dt / PULSE_DECAY);
    m.flow += dt * (reducedMotion ? 0.1 : 0.55 + 1.5 * m.energy + 1.2 * m.pulse);
    return m;
  }
}
