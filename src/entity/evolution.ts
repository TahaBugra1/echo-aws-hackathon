import { clamp01, clampDelta } from '../audio/audioMath';
import type { AudioFeatures, EvolutionStage, EvolutionView, VoiceProfile } from '../types';

/** Persistent, bounded session growth. Stages only move forward. */
export const EVOLUTION_CONFIG = {
  thresholds: [0, 6, 16, 30] as const,  // weighted seconds of interaction per stage
  growthSeconds: 34,
  affinitySeconds: 16,
  baseRate: 0.35,
  levelRate: 0.65,
  onsetBonus: 0.4,
} as const;

export const EVOLUTION_STAGES = ['İlk form', 'Hareket artışı', 'Yeni katmanlar', 'Gelişmiş form'] as const;

export class Evolution {
  experience = 0;
  stage: EvolutionStage = 0;
  /** Long-term band balance of the interaction; slowly reshapes the body within fixed bounds. */
  readonly affinity: { low: number; mid: number; high: number };

  constructor(profile: Pick<VoiceProfile, 'low' | 'mid' | 'high'>) {
    this.affinity = { low: clamp01(profile.low), mid: clamp01(profile.mid), high: clamp01(profile.high) };
  }

  /** Returns true when a new stage is reached. */
  step(f: AudioFeatures, deltaSeconds: number): boolean {
    const dt = clampDelta(deltaSeconds);
    if (!f.voiced) return false;
    this.experience += dt * (EVOLUTION_CONFIG.baseRate + EVOLUTION_CONFIG.levelRate * clamp01(f.level))
      + (f.onset ? EVOLUTION_CONFIG.onsetBonus * clamp01(f.transient) : 0);
    const total = f.low + f.mid + f.high;
    if (total > 0.06) {
      const k = 1 - Math.exp(-dt / EVOLUTION_CONFIG.affinitySeconds);
      this.affinity.low += (f.low / total - this.affinity.low) * k;
      this.affinity.mid += (f.mid / total - this.affinity.mid) * k;
      this.affinity.high += (f.high / total - this.affinity.high) * k;
    }
    const before = this.stage;
    while (this.stage < 3 && this.experience >= EVOLUTION_CONFIG.thresholds[this.stage + 1]) this.stage = (this.stage + 1) as EvolutionStage;
    return this.stage !== before;
  }

  get growth(): number { return clamp01(this.experience / EVOLUTION_CONFIG.growthSeconds); }

  view(out: EvolutionView): EvolutionView {
    out.stage = this.stage;
    out.growth = this.growth;
    out.affinity.low = this.affinity.low;
    out.affinity.mid = this.affinity.mid;
    out.affinity.high = this.affinity.high;
    return out;
  }
}
