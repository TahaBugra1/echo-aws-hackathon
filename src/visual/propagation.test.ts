import { expect, it } from 'vitest';
import { cornerRadius, shockRadius, SHOCK_DURATION, waveInfluence } from './propagation';

it('reaches the furthest viewport corner within the propagation duration', () => {
  for (const [w, h] of [[1920, 1080], [1366, 768], [390, 844]]) {
    const cx = w / 2, cy = h * .52;
    const limit = cornerRadius(w, h, cx, cy);
    for (const [x, y] of [[0, 0], [w, 0], [0, h], [w, h]]) {
      expect(shockRadius(SHOCK_DURATION, 180, limit)).toBeGreaterThan(Math.hypot(x - cx, y - cy));
    }
  }
});

it('illuminates distant particles later than nearby particles', () => {
  expect(waveInfluence(250, 250, 60)).toBe(1);
  expect(waveInfluence(750, 250, 60)).toBeLessThan(.001);
  expect(waveInfluence(750, 750, 60)).toBe(1);
  expect(waveInfluence(250, 750, 60)).toBeLessThan(.001);
});
