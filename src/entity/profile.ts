import { clamp01, clampDelta } from '../audio/audioMath';
import type { ArchetypeId, AudioFeatures, FigureForm, VoiceProfile } from '../types';
import { ARCHETYPE_ORDER } from './archetypes';

export const ANALYSIS_CONFIG = {
  seconds: 8,               // analysis time; advances while sound is present or during short pauses
  minimumVoicedSeconds: 1.6,
  pauseHoldSeconds: 1,
  dynamicsScale: 4,         // |Δlevel| per second mapped to dynamics = 1
  pulseScale: 5,            // onsets per second mapped to pulse = 1
  maxPitchSamples: 1024,
} as const;

/** Pitch register → body form. Artistic mapping; an unclear pitch yields the androgynous form. */
export const FORM_CONFIG = {
  masculineBelowHz: 150,
  feminineAboveHz: 175,
  minimumPitchedShare: 0.15,
  minimumPitchSamples: 12,
} as const;

export class ProfileAccumulator {
  elapsed = 0;
  voiced = 0;
  private sinceVoice = Infinity;
  private previous = 0;
  private onsets = 0;
  private change = 0;
  private level = 0;
  private low = 0;
  private mid = 0;
  private high = 0;
  private centroid = 0;
  private voicedFrames = 0;
  private pitchCount = 0;
  private readonly pitches = new Float32Array(ANALYSIS_CONFIG.maxPitchSamples);

  add(f: AudioFeatures, deltaSeconds: number): void {
    const dt = clampDelta(deltaSeconds);
    this.sinceVoice = f.voiced ? 0 : this.sinceVoice + dt;
    if (this.sinceVoice > ANALYSIS_CONFIG.pauseHoldSeconds) { this.previous = f.level; return; }
    this.elapsed += dt;
    this.change += Math.abs(clamp01(f.level) - this.previous);
    this.previous = clamp01(f.level);
    if (f.onset) this.onsets++;
    if (!f.voiced) return;
    this.voiced += dt;
    this.voicedFrames++;
    this.level += clamp01(f.level) * dt;
    this.low += clamp01(f.low) * dt;
    this.mid += clamp01(f.mid) * dt;
    this.high += clamp01(f.high) * dt;
    this.centroid += clamp01(f.centroid) * dt;
    if (f.pitch > 0 && Number.isFinite(f.pitch) && this.pitchCount < this.pitches.length) this.pitches[this.pitchCount++] = f.pitch;
  }

  get complete(): boolean {
    return this.elapsed >= ANALYSIS_CONFIG.seconds && this.voiced >= ANALYSIS_CONFIG.minimumVoicedSeconds;
  }

  get progress(): number {
    if (this.complete) return 1;
    return Math.min(0.97, this.elapsed / ANALYSIS_CONFIG.seconds);
  }

  profile(): VoiceProfile {
    const voiced = Math.max(1e-6, this.voiced), elapsed = Math.max(1e-6, this.elapsed);
    const low = this.low / voiced, mid = this.mid / voiced, high = this.high / voiced;
    const total = low + mid + high;
    let pitch = 0;
    if (this.pitchCount >= FORM_CONFIG.minimumPitchSamples) {
      const sorted = Array.from(this.pitches.subarray(0, this.pitchCount)).sort((a, b) => a - b);
      pitch = sorted[Math.floor(sorted.length / 2)];
    }
    return {
      energy: clamp01(this.level / voiced),
      dynamics: clamp01(this.change / elapsed / ANALYSIS_CONFIG.dynamicsScale),
      pulse: clamp01(this.onsets / elapsed / ANALYSIS_CONFIG.pulseScale),
      low: total > 1e-6 ? low / total : 1 / 3,
      mid: total > 1e-6 ? mid / total : 1 / 3,
      high: total > 1e-6 ? high / total : 1 / 3,
      brightness: clamp01(this.centroid / voiced),
      continuity: clamp01(this.voiced / elapsed),
      pitch,
      pitched: this.voicedFrames ? clamp01(this.pitchCount / this.voicedFrames) : 0,
    };
  }
}

type Trait = Exclude<keyof VoiceProfile, 'pitch' | 'pitched'>;
const TRAITS: readonly Trait[] = ['energy', 'dynamics', 'pulse', 'low', 'mid', 'high', 'brightness', 'continuity'];
const WEIGHTS: Record<Trait, number> = { energy: 1, dynamics: 1, pulse: 1, low: 0.8, mid: 0.8, high: 0.8, brightness: 1.2, continuity: 0.8 };

/** Prototype profiles for the artistic archetype mapping (nearest prototype wins). */
// Kıvılcım: staccato, accented, bright. Gelgit: soft, continuous, dark (humming).
// Fırtına: loud and powerful. Yankı: rhythmic, mid-focused (typical speech).
// Kozmik: airy, bright, sustained (whistling, sibilant or breathy sounds).
export const PROTOTYPES: Record<ArchetypeId, Record<Trait, number>> = {
  kivilcim: { energy: 0.4, dynamics: 0.78, pulse: 0.7, low: 0.28, mid: 0.37, high: 0.35, brightness: 0.62, continuity: 0.5 },
  gelgit: { energy: 0.3, dynamics: 0.12, pulse: 0.08, low: 0.5, mid: 0.38, high: 0.12, brightness: 0.28, continuity: 0.92 },
  firtina: { energy: 0.78, dynamics: 0.5, pulse: 0.42, low: 0.48, mid: 0.38, high: 0.14, brightness: 0.38, continuity: 0.75 },
  yanki: { energy: 0.45, dynamics: 0.5, pulse: 0.5, low: 0.38, mid: 0.45, high: 0.17, brightness: 0.4, continuity: 0.68 },
  kozmik: { energy: 0.4, dynamics: 0.22, pulse: 0.15, low: 0.2, mid: 0.4, high: 0.4, brightness: 0.75, continuity: 0.85 },
};

export function archetypeDistance(profile: VoiceProfile, archetype: ArchetypeId): number {
  const prototype = PROTOTYPES[archetype];
  let sum = 0;
  for (const trait of TRAITS) {
    const value = Number.isFinite(profile[trait]) ? clamp01(profile[trait]) : 0.5;
    sum += WEIGHTS[trait] * (value - prototype[trait]) ** 2;
  }
  return Math.sqrt(sum);
}

export function classifyArchetype(profile: VoiceProfile): ArchetypeId {
  let best: ArchetypeId = ARCHETYPE_ORDER[0];
  let bestDistance = Infinity;
  for (const archetype of ARCHETYPE_ORDER) {
    const distance = archetypeDistance(profile, archetype);
    if (distance < bestDistance - 1e-9) { best = archetype; bestDistance = distance; }
  }
  return best;
}

export function classifyForm(profile: Pick<VoiceProfile, 'pitch' | 'pitched'>): FigureForm {
  if (!Number.isFinite(profile.pitch) || profile.pitch <= 0 || !(profile.pitched >= FORM_CONFIG.minimumPitchedShare)) return 'androgynous';
  if (profile.pitch < FORM_CONFIG.masculineBelowHz) return 'masculine';
  if (profile.pitch > FORM_CONFIG.feminineAboveHz) return 'feminine';
  return 'androgynous';
}
