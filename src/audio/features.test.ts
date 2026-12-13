import { describe, expect, it } from 'vitest';
import { FeatureShaper, TransientDetector, VoiceGate, bandLevel, createBandPowers, createRawFrame, measureBands, minimumFloor, normalizeCentroid, silentFeatures } from './features';
import { estimatePitch } from './pitch';

const SAMPLE_RATE = 48000, FFT = 2048;
function spectrumWithPeak(hz: number, db = -30): Float32Array {
  const bins = new Float32Array(FFT / 2).fill(-120);
  bins[Math.round(hz / (SAMPLE_RATE / FFT))] = db;
  return bins;
}

describe('frekans bantları', () => {
  it('tepe frekansını doğru banda ve ağırlık merkezine yerleştirir', () => {
    const bands = createBandPowers();
    measureBands(spectrumWithPeak(110), SAMPLE_RATE, FFT, bands);
    expect(bands.low).toBeGreaterThan(0);
    expect(bands.mid + bands.high).toBe(0);
    measureBands(spectrumWithPeak(1000), SAMPLE_RATE, FFT, bands);
    expect(bands.mid).toBeGreaterThan(0);
    expect(bands.low + bands.high).toBe(0);
    measureBands(spectrumWithPeak(5000), SAMPLE_RATE, FFT, bands);
    expect(bands.high).toBeGreaterThan(0);
    expect(normalizeCentroid(bands.centroidHz)).toBeGreaterThan(normalizeCentroid(1000));
  });
  it('kalibre edilmiş tabanın altında sıfır, üstünde artan ve sınırlı değer verir', () => {
    const floor = minimumFloor(40);
    expect(bandLevel(floor, floor)).toBe(0);
    expect(bandLevel(floor * 1000, floor)).toBeGreaterThan(bandLevel(floor * 100, floor));
    expect(bandLevel(1e9, floor)).toBe(1);
    expect(bandLevel(NaN, floor)).toBe(0);
    expect(bandLevel(floor * 100, floor, 5)).toBeGreaterThan(bandLevel(floor * 100, floor, 1));
    expect(normalizeCentroid(NaN)).toBe(0);
  });
});

describe('geçici vurgu ve ses kapısı', () => {
  it('tek bir vuruşta bir kez tetiklenir, yeniden kurulduktan sonra tekrar tetiklenir', () => {
    const detector = new TransientDetector();
    let fired = 0;
    const run = (level: number, frames: number) => { for (let i = 0; i < frames; i++) { detector.step(level, 1 / 60); if (detector.fired) fired++; } };
    run(0, 30); run(0.9, 60);
    expect(fired).toBe(1);
    run(0, 90); run(0.9, 10);
    expect(fired).toBe(2);
    expect(detector.value).toBeGreaterThan(0.5);
  });
  it('kapı histerezisle açılır ve bekleme süresinden sonra kapanır', () => {
    const gate = new VoiceGate();
    expect(gate.step(0.05, 1 / 60)).toBe(false);
    expect(gate.step(0.08, 1 / 60)).toBe(true);
    expect(gate.step(0.05, 1 / 60)).toBe(true);
    for (let i = 0; i < 10; i++) gate.step(0.01, 1 / 60);
    expect(gate.open).toBe(true);
    for (let i = 0; i < 20; i++) gate.step(0.01, 1 / 60);
    expect(gate.open).toBe(false);
  });
  it('sessizlikte bantları ve perdeyi sıfırlar', () => {
    const shaper = new FeatureShaper();
    const raw = { ...createRawFrame(), level: 0, low: 1, mid: 1, high: 1, pitch: 200 };
    const out = silentFeatures();
    for (let i = 0; i < 60; i++) shaper.step(raw, 1 / 60, out);
    expect(out.low + out.mid + out.high).toBe(0);
    expect(out.pitch).toBe(0);
  });
});

describe('ses perdesi', () => {
  const scratch = new Float32Array(2048);
  const tone = (hz: number, saw = false) => Float32Array.from({ length: 2048 }, (_, i) => {
    const phase = (i * hz / SAMPLE_RATE) % 1;
    return 0.3 * (saw ? 2 * phase - 1 : Math.sin(2 * Math.PI * phase));
  });
  it('erkek ve kadın konuşma aralığındaki temel frekansı bulur', () => {
    for (const hz of [95, 120, 165, 210, 260]) {
      expect(Math.abs(estimatePitch(tone(hz), SAMPLE_RATE, scratch) - hz) / hz).toBeLessThan(0.03);
      expect(Math.abs(estimatePitch(tone(hz, true), SAMPLE_RATE, scratch) - hz) / hz).toBeLessThan(0.03);
    }
  });
  it('sessizlikte, gürültüde ve geçersiz örnekte sıfır döner', () => {
    expect(estimatePitch(new Float32Array(2048), SAMPLE_RATE, scratch)).toBe(0);
    let state = 7;
    const noise = Float32Array.from({ length: 2048 }, () => { state = (state * 1103515245 + 12345) >>> 0; return (state / 4294967296 - 0.5) * 0.6; });
    expect(estimatePitch(noise, SAMPLE_RATE, scratch)).toBe(0);
    expect(estimatePitch(Float32Array.from({ length: 2048 }, () => NaN), SAMPLE_RATE, scratch)).toBe(0);
  });
});
