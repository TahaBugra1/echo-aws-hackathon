import type { AudioFeatures } from '../types';
import { approach, clamp01, clampDelta } from './audioMath';

/** Every tunable used to turn FFT frames into calibrated features. */
export const FEATURE_CONFIG = {
  lowHz: 40,
  midHz: 250,
  highHz: 2000,
  topHz: 9000,
  binFloorDb: -100,
  minimumFloorDb: -95,      // per-bin floor used when calibration measured digital silence
  gateDb: 6,                // a band responds only this far above its calibrated floor
  rangeDb: 40,              // dB above the gate mapped to the full 0–1 range
  referenceSensitivity: 2.2,
  bandAttack: 0.05,
  bandRelease: 0.3,
  centroidSeconds: 0.25,
  centroidLowHz: 150,
  centroidHighHz: 6000,
  sustainAttack: 0.9,
  sustainRelease: 1.6,
  onsetFast: 0.03,
  onsetSlow: 0.35,
  onsetThreshold: 0.11,
  onsetCooldown: 0.18,
  transientDecay: 0.32,
  gateOpen: 0.07,
  gateClose: 0.035,
  gateHold: 0.3,
} as const;

export function silentFeatures(): AudioFeatures {
  return { level: 0, low: 0, mid: 0, high: 0, centroid: 0.5, transient: 0, sustain: 0, pitch: 0, voiced: false, onset: false };
}

export function copyFeatures(from: AudioFeatures, to: AudioFeatures): AudioFeatures {
  to.level = from.level; to.low = from.low; to.mid = from.mid; to.high = from.high;
  to.centroid = from.centroid; to.transient = from.transient; to.sustain = from.sustain;
  to.pitch = from.pitch; to.voiced = from.voiced; to.onset = from.onset;
  return to;
}

export interface BandPowers { low: number; mid: number; high: number; centroidHz: number; lowBins: number; midBins: number; highBins: number }
export function createBandPowers(): BandPowers {
  return { low: 0, mid: 0, high: 0, centroidHz: 0, lowBins: 0, midBins: 0, highBins: 0 };
}

/** Integrates linear FFT power (from dB bins) into three bands and a spectral centroid. */
export function measureBands(db: ArrayLike<number>, sampleRate: number, fftSize: number, out: BandPowers): BandPowers {
  let low = 0, mid = 0, high = 0, weighted = 0, total = 0, lowBins = 0, midBins = 0, highBins = 0;
  const hz = sampleRate / fftSize;
  if (Number.isFinite(hz) && hz > 0) {
    const first = Math.max(1, Math.ceil(FEATURE_CONFIG.lowHz / hz));
    const last = Math.min(db.length - 1, Math.floor(FEATURE_CONFIG.topHz / hz));
    for (let i = first; i <= last; i++) {
      const frequency = i * hz;
      const band = frequency < FEATURE_CONFIG.midHz ? 0 : frequency < FEATURE_CONFIG.highHz ? 1 : 2;
      if (band === 0) lowBins++; else if (band === 1) midBins++; else highBins++;
      const value = db[i];
      if (!Number.isFinite(value) || value < FEATURE_CONFIG.binFloorDb) continue;
      const power = Math.pow(10, value / 10);
      if (band === 0) low += power; else if (band === 1) mid += power; else high += power;
      weighted += frequency * power;
      total += power;
    }
  }
  out.low = low; out.mid = mid; out.high = high;
  out.centroidHz = total > 0 ? weighted / total : 0;
  out.lowBins = lowBins; out.midBins = midBins; out.highBins = highBins;
  return out;
}

export function minimumFloor(bins: number): number {
  return Math.max(1, bins) * Math.pow(10, FEATURE_CONFIG.minimumFloorDb / 10);
}

/** Maps band power to 0–1 by its level in dB above the calibrated ambient floor. */
export function bandLevel(power: number, floor: number, sensitivity: number = FEATURE_CONFIG.referenceSensitivity): number {
  if (!Number.isFinite(power) || power <= 0) return 0;
  const reference = Number.isFinite(floor) && floor > 0 ? floor : 1e-12;
  const gain = Number.isFinite(sensitivity) ? Math.max(0.5, Math.min(5, sensitivity)) : FEATURE_CONFIG.referenceSensitivity;
  const excess = 10 * Math.log10(power / reference) + 6 * Math.log2(gain / FEATURE_CONFIG.referenceSensitivity);
  return clamp01((excess - FEATURE_CONFIG.gateDb) / FEATURE_CONFIG.rangeDb);
}

export function normalizeCentroid(hz: number): number {
  if (!Number.isFinite(hz) || hz <= 0) return 0;
  return clamp01(Math.log2(hz / FEATURE_CONFIG.centroidLowHz) / Math.log2(FEATURE_CONFIG.centroidHighHz / FEATURE_CONFIG.centroidLowHz));
}

/** Onsets from a fast/slow envelope pair. Re-arms only after the rise falls back, so one hit fires once. */
export class TransientDetector {
  value = 0;
  fired = false;
  private fast = 0;
  private slow = 0;
  private cooldown = 0;
  private armed = true;
  private peakWindow = 0;

  reset(): void { this.value = 0; this.fired = false; this.fast = 0; this.slow = 0; this.cooldown = 0; this.armed = true; this.peakWindow = 0; }

  step(level: number, deltaSeconds: number): number {
    const x = clamp01(level), dt = clampDelta(deltaSeconds);
    this.fast += (x - this.fast) * (1 - Math.exp(-dt / FEATURE_CONFIG.onsetFast));
    this.slow += (x - this.slow) * (1 - Math.exp(-dt / FEATURE_CONFIG.onsetSlow));
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.value *= Math.exp(-dt / FEATURE_CONFIG.transientDecay);
    this.fired = false;
    const rise = this.fast - this.slow;
    // Follow the rise for a few frames after firing so the value reflects the full hit.
    if (this.peakWindow > 0) { this.peakWindow -= dt; this.value = Math.max(this.value, clamp01(rise * 2.2)); }
    if (rise < FEATURE_CONFIG.onsetThreshold * 0.5) this.armed = true;
    if (this.armed && rise > FEATURE_CONFIG.onsetThreshold && this.cooldown <= 0) {
      this.value = Math.max(this.value, clamp01(rise * 2.2));
      this.cooldown = FEATURE_CONFIG.onsetCooldown;
      this.armed = false;
      this.fired = true;
      this.peakWindow = 0.08;
    }
    return this.value;
  }
}

/** Sound-present gate with separate open/close thresholds and a hold time. */
export class VoiceGate {
  open = false;
  private hold = 0;
  reset(): void { this.open = false; this.hold = 0; }
  step(level: number, deltaSeconds: number): boolean {
    const x = clamp01(level);
    if (x >= FEATURE_CONFIG.gateOpen) { this.open = true; this.hold = FEATURE_CONFIG.gateHold; }
    else if (this.open) {
      if (x > FEATURE_CONFIG.gateClose) this.hold = FEATURE_CONFIG.gateHold;
      else { this.hold -= clampDelta(deltaSeconds); if (this.hold <= 0) this.open = false; }
    }
    return this.open;
  }
}

/** Uncalibrated targets for one frame, produced by the microphone engine or by a synthetic script. */
export interface RawFrame { level: number; low: number; mid: number; high: number; centroid: number; pitch: number }
export function createRawFrame(): RawFrame { return { level: 0, low: 0, mid: 0, high: 0, centroid: 0.5, pitch: 0 }; }

/**
 * Shared final stage for every input source: band smoothing, onset detection,
 * sustain envelope and the voice gate. Microphone and demo frames pass through
 * exactly the same code.
 */
export class FeatureShaper {
  private readonly onsets = new TransientDetector();
  private readonly gate = new VoiceGate();

  reset(out: AudioFeatures): void {
    this.onsets.reset();
    this.gate.reset();
    copyFeatures(silentFeatures(), out);
  }

  step(raw: RawFrame, deltaSeconds: number, out: AudioFeatures): AudioFeatures {
    const dt = clampDelta(deltaSeconds);
    const level = clamp01(raw.level);
    const presence = clamp01(level * 2.5);
    const { bandAttack: a, bandRelease: r } = FEATURE_CONFIG;
    out.level = level;
    out.low = approach(out.low, clamp01(raw.low) * presence, dt, a, r);
    out.mid = approach(out.mid, clamp01(raw.mid) * presence, dt, a, r);
    out.high = approach(out.high, clamp01(raw.high) * presence, dt, a, r);
    if (level > 0.04) out.centroid = approach(out.centroid, clamp01(raw.centroid), dt, FEATURE_CONFIG.centroidSeconds, FEATURE_CONFIG.centroidSeconds);
    out.sustain = approach(out.sustain, level, dt, FEATURE_CONFIG.sustainAttack, FEATURE_CONFIG.sustainRelease);
    out.transient = this.onsets.step(level, dt);
    out.onset = this.onsets.fired;
    out.voiced = this.gate.step(level, dt);
    out.pitch = out.voiced && Number.isFinite(raw.pitch) && raw.pitch > 0 ? raw.pitch : 0;
    return out;
  }
}
