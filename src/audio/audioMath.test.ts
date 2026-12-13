import { describe, expect, it } from 'vitest';
import { calculateNoiseGate, calculateRms, clamp01, normalizeIntensity, smoothIntensity } from './audioMath';

describe('yerel ses hesapları', () => {
  it('hassasiyet sessizliği yükseltmeden düşük sesi güçlendirir', () => {
    const gate = calculateNoiseGate(.01);
    expect(normalizeIntensity(.01, gate, 5)).toBe(0);
    expect(normalizeIntensity(.06, gate, 2.2)).toBeGreaterThan(.4);
    expect(normalizeIntensity(.06, gate, 2.2)).toBeGreaterThan(normalizeIntensity(.06, gate, 1));
    expect(normalizeIntensity(.06, gate, NaN)).toBe(normalizeIntensity(.06, gate, 1));
  });
  it('RMS değerini ve sessizliği hesaplar', () => {
    expect(calculateRms([0.5, -0.5, 0.5, -0.5])).toBe(0.5);
    expect(calculateRms([0, 0, 0])).toBe(0);
    expect(calculateRms([])).toBe(0);
    expect(calculateRms([NaN])).toBe(0);
    expect(calculateRms([Infinity])).toBe(0);
  });
  it('geçersiz değerleri güvenli aralıkta tutar', () => {
    expect(clamp01(NaN)).toBe(0);
    expect(clamp01(Infinity)).toBe(0);
    expect(clamp01(-2)).toBe(0);
    expect(clamp01(2)).toBe(1);
  });
  it('ortam sesini bastırır ve güçlü sesi bire sınırlar', () => {
    const gate = calculateNoiseGate(0.02);
    expect(gate).toBeGreaterThan(0.02);
    expect(normalizeIntensity(0.02, gate)).toBe(0);
    expect(normalizeIntensity(gate + 0.1, gate)).toBeGreaterThan(0);
    expect(normalizeIntensity(1, gate)).toBe(1);
    expect(normalizeIntensity(NaN, gate)).toBe(0);
    expect(calculateNoiseGate(NaN)).toBeGreaterThan(0);
  });
  it('atak salımdan hızlıdır; sessizliğe yumuşak döner', () => {
    const attack = smoothIntensity(0, 1, 0.016);
    const release = 1 - smoothIntensity(1, 0, 0.016);
    expect(attack).toBeGreaterThan(release);
    let intensity = 1;
    for (let i = 0; i < 200; i++) intensity = smoothIntensity(intensity, 0, 0.016);
    expect(intensity).toBeLessThan(0.001);
    expect(smoothIntensity(0.5, 1, NaN)).toBe(0.5);
  });
});
