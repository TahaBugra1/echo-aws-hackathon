export const AUDIO_CONFIG = {
  calibrationMs: 1500,
  minimumCalibrationFrames: 12,
  gateMultiplier: 1.65,
  gateMargin: 0.006,
  minimumGate: 0.008,
  dynamicRange: 0.22,
  attackSeconds: 0.065,
  releaseSeconds: 0.42,
  permissionTimeoutMs: 20000,
} as const;

export function clamp01(value: number): number {
  return Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;
}

export function calculateRms(samples: ArrayLike<number>): number {
  if (samples.length === 0) return 0;
  let sum = 0;
  for (let i = 0; i < samples.length; i++) {
    if (!Number.isFinite(samples[i])) return 0;
    sum += samples[i] * samples[i];
  }
  return Math.sqrt(sum / samples.length);
}

export function calculateNoiseGate(baseline: number): number {
  return Math.min(0.8, Math.max(AUDIO_CONFIG.minimumGate,
    clamp01(baseline) * AUDIO_CONFIG.gateMultiplier + AUDIO_CONFIG.gateMargin));
}

export function normalizeIntensity(rms: number, gate: number, sensitivity = 1): number {
  const gain = Number.isFinite(sensitivity) ? Math.max(0.5, Math.min(5, sensitivity)) : 1;
  return Math.pow(clamp01((rms - gate) * gain / AUDIO_CONFIG.dynamicRange), 0.68);
}

/** Frame time in seconds, limited so that a stalled tab cannot cause a visual jump. */
export function clampDelta(deltaSeconds: number): number {
  return Number.isFinite(deltaSeconds) ? Math.max(0, Math.min(deltaSeconds, 0.1)) : 0;
}

/** Exponential attack/release follower for any finite value. */
export function approach(current: number, target: number, deltaSeconds: number, attack: number, release: number): number {
  if (!Number.isFinite(target)) return current;
  const tau = Math.max(1e-4, target > current ? attack : release);
  return current + (target - current) * (1 - Math.exp(-clampDelta(deltaSeconds) / tau));
}

export function smoothIntensity(current: number, target: number, deltaSeconds: number): number {
  const tau = target > current ? AUDIO_CONFIG.attackSeconds : AUDIO_CONFIG.releaseSeconds;
  const dt = Number.isFinite(deltaSeconds) ? Math.max(0, Math.min(deltaSeconds, 0.1)) : 0;
  return clamp01(clamp01(current) + (clamp01(target) - clamp01(current)) * (1 - Math.exp(-dt / tau)));
}
