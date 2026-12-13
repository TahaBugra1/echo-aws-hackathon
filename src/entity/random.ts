/** Deterministic helpers shared by identity creation and the renderer. */

export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Integer hash mapped to [0, 1). */
export function hash01(n: number): number {
  let x = Math.imul((n | 0) ^ 0x27d4eb2d, 0x165667b1);
  x ^= x >>> 15;
  x = Math.imul(x, 0x85ebca6b);
  x ^= x >>> 13;
  return (x >>> 0) / 4294967296;
}

/** Smooth 1D value noise in [0, 1]. */
export function noise1(x: number, seed = 0): number {
  const i = Math.floor(x), f = x - i;
  const u = f * f * (3 - 2 * f);
  const offset = Math.imul(seed | 0, 7919);
  return hash01(i + offset) * (1 - u) + hash01(i + 1 + offset) * u;
}

/** FNV-1a over quantized values. */
export function hashValues(values: readonly number[], nonce: number): number {
  let hash = 2166136261 ^ (nonce >>> 0);
  for (const value of values) {
    const q = Number.isFinite(value) ? Math.round(value * 4096) : 0;
    hash = Math.imul(hash ^ (q & 0xffff), 16777619);
    hash = Math.imul(hash ^ (q >>> 16), 16777619);
  }
  hash = Math.imul(hash ^ (hash >>> 13), 0x5bd1e995);
  return (hash ^ (hash >>> 15)) >>> 0;
}

export function randomNonce(): number {
  const crypto = globalThis.crypto;
  if (crypto?.getRandomValues) return crypto.getRandomValues(new Uint32Array(1))[0];
  return Math.floor(Math.random() * 4294967296) >>> 0;
}
