/** Fundamental-frequency estimation for the analysis window only. */
export const PITCH_CONFIG = {
  minHz: 70,
  maxHz: 420,
  targetRate: 16000,  // the frame is decimated to roughly this rate before analysis
  threshold: 0.2,     // cumulative mean normalized difference threshold (YIN)
  minimumRms: 0.004,
} as const;

/**
 * YIN-style estimate. Returns 0 when the frame is silent or not clearly periodic.
 * `scratch` must hold at least samples.length values; it is overwritten.
 */
export function estimatePitch(samples: ArrayLike<number>, sampleRate: number, scratch: Float32Array): number {
  if (!Number.isFinite(sampleRate) || sampleRate <= 0 || samples.length < 64) return 0;
  const step = Math.max(1, Math.round(sampleRate / PITCH_CONFIG.targetRate));
  const rate = sampleRate / step;
  const half = Math.floor(scratch.length / 2);
  const n = Math.min(Math.floor(samples.length / step), half);
  let energy = 0;
  for (let i = 0; i < n; i++) {
    let sum = 0;
    for (let k = 0; k < step; k++) {
      const value = samples[i * step + k];
      if (!Number.isFinite(value)) return 0;
      sum += value;
    }
    const v = sum / step;
    scratch[i] = v;
    energy += v * v;
  }
  if (Math.sqrt(energy / Math.max(1, n)) < PITCH_CONFIG.minimumRms) return 0;
  const minLag = Math.max(2, Math.floor(rate / PITCH_CONFIG.maxHz));
  const maxLag = Math.min(Math.floor(n / 2), Math.ceil(rate / PITCH_CONFIG.minHz));
  if (maxLag <= minLag + 2) return 0;
  const window = n - maxLag;
  const cmnd = scratch.subarray(half, half + maxLag + 2);
  let running = 0;
  cmnd[0] = 1;
  for (let tau = 1; tau <= maxLag; tau++) {
    let d = 0;
    for (let i = 0; i < window; i++) {
      const diff = scratch[i] - scratch[i + tau];
      d += diff * diff;
    }
    running += d;
    cmnd[tau] = running > 0 ? (d * tau) / running : 1;
  }
  for (let tau = minLag; tau < maxLag; tau++) {
    if (cmnd[tau] >= PITCH_CONFIG.threshold) continue;
    while (tau + 1 < maxLag && cmnd[tau + 1] < cmnd[tau]) tau++;
    const a = cmnd[tau - 1], b = cmnd[tau], c = cmnd[tau + 1];
    const denominator = a - 2 * b + c;
    const offset = Math.abs(denominator) > 1e-9 ? Math.max(-1, Math.min(1, (a - c) / (2 * denominator))) : 0;
    const hz = rate / (tau + offset);
    return hz >= PITCH_CONFIG.minHz && hz <= PITCH_CONFIG.maxHz ? hz : 0;
  }
  return 0;
}
