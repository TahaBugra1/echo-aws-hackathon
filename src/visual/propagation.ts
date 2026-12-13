export const SHOCK_DURATION = 1.2;
export const SHOCK_LIFETIME = 1.55;

export function cornerRadius(width: number, height: number, cx: number, cy: number): number {
  return Math.hypot(Math.max(cx, width - cx), Math.max(cy, height - cy));
}

export function shockRadius(age: number, originRadius: number, limit: number): number {
  return originRadius + Math.max(0, age) / SHOCK_DURATION * (limit + 90 - originRadius);
}

export function waveInfluence(distance: number, waveRadius: number, width: number): number {
  const delta = (distance - waveRadius) / Math.max(1, width);
  return Math.exp(-delta * delta * 2);
}
