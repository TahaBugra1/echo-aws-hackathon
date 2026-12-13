import { clampDelta } from '../audio/audioMath';
import type { AudioFeatures, EntityIdentity, EntityStage } from '../types';
import { Evolution } from './evolution';
import { createIdentity } from './identity';
import { ProfileAccumulator } from './profile';

export const EMERGENCE_SECONDS = 4.6;
export type SessionEvent = 'identity' | 'alive' | 'evolved' | null;

/**
 * One entity's life: seed → analysis → emergence → alive.
 * The identity is created exactly once; later sound only feeds evolution.
 */
export class EntitySession {
  stage: EntityStage = 'seed';
  identity: EntityIdentity | null = null;
  evolution: Evolution | null = null;
  emergence = 0;
  readonly analysis = new ProfileAccumulator();

  constructor(readonly nonce: number, private readonly emergenceSeconds = EMERGENCE_SECONDS) {}

  beginAnalysis(): void {
    if (this.stage === 'seed') this.stage = 'analyzing';
  }

  step(f: AudioFeatures, deltaSeconds: number): SessionEvent {
    const dt = clampDelta(deltaSeconds);
    switch (this.stage) {
      case 'analyzing':
        this.analysis.add(f, dt);
        if (!this.analysis.complete) return null;
        this.identity = createIdentity(this.analysis.profile(), this.nonce);
        this.evolution = new Evolution(this.identity.profile);
        this.stage = 'emerging';
        this.emergence = 0;
        return 'identity';
      case 'emerging':
        this.emergence = Math.min(1, this.emergence + dt / this.emergenceSeconds);
        if (this.emergence < 1) return null;
        this.stage = 'alive';
        return 'alive';
      case 'alive':
        return this.evolution?.step(f, dt) ? 'evolved' : null;
      default:
        return null;
    }
  }
}
