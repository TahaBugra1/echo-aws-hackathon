import { clamp01 } from '../audio/audioMath';
import type { RawFrame } from '../audio/features';
import { hash01 } from '../entity/random';
import type { AudioFeatures } from '../types';

/**
 * Deterministic "sample transformation". Synthetic raw frames go through the
 * same FeatureShaper → EntitySession → MorphologyEngine → renderer pipeline as
 * the microphone. Nothing here is a prerecorded animation.
 */
export const DEMO_DURATION = 58;
export const DEMO_NONCE = 0x5eedc0de;
export const DEMO_ANALYSIS_START = 1.5;

export interface DemoChapter { readonly start: number; readonly title: string; readonly detail: string }
export const DEMO_CHAPTERS: readonly DemoChapter[] = [
  { start: 0, title: 'Sessizlik', detail: 'Tohum ilk sesi bekliyor.' },
  { start: 1.5, title: 'Ses analizi', detail: 'Tını, ritim, enerji ve ses perdesi ölçülüyor.' },
  { start: 9.5, title: 'Doğuş', detail: 'Enerji çekirdekte toplanıyor, beden biçimleniyor.' },
  { start: 14, title: 'Derin tonlar', detail: 'Bas frekanslar bedeni genişletip kalınlaştırıyor.' },
  { start: 20, title: 'Orta frekanslar', detail: 'Zarlar kıvrılıyor, saçlar ve uzantılar yön değiştiriyor.' },
  { start: 26, title: 'Tiz frekanslar', detail: 'İnce lifler dallanıyor, ayrıntılar çoğalıyor.' },
  { start: 32, title: 'Karışık ses', detail: 'Bütün bantlar birlikte silueti dönüştürüyor.' },
  { start: 37, title: 'Ani ses', detail: 'Geçici vurgu şok dalgası ve parçacık patlaması üretiyor.' },
  { start: 40, title: 'Kalıcı evrim', detail: 'Etkileşim biriktikçe yeni katmanlar kalıcılaşıyor.' },
  { start: 52, title: 'Dinginlik', detail: 'Varlık sakinleşiyor; kimliği ve evrimi korunuyor.' },
];

export function demoChapterAt(seconds: number): number {
  let index = 0;
  for (let i = 0; i < DEMO_CHAPTERS.length; i++) if (seconds >= DEMO_CHAPTERS[i].start) index = i;
  return index;
}

const ease = (x: number): number => { const t = clamp01(x); return t * t * (3 - 2 * t); };
const hit = (t: number, at: number): number => (t < at ? 0 : ease((t - at) / 0.03) * Math.exp(-(t - at) / 0.22));

function set(out: RawFrame, level: number, low: number, mid: number, high: number, centroid: number, pitch: number): RawFrame {
  out.level = clamp01(level); out.low = clamp01(low); out.mid = clamp01(mid); out.high = clamp01(high);
  out.centroid = clamp01(centroid); out.pitch = pitch;
  return out;
}

export function demoRaw(t: number, out: RawFrame): RawFrame {
  const s = Math.sin;
  if (!Number.isFinite(t) || t < DEMO_ANALYSIS_START || t >= DEMO_DURATION) return set(out, 0, 0, 0, 0, 0.5, 0);
  const pitch = 212 + 14 * s(t * 1.7);
  if (t < 9.5) {
    // Smooth, bright, continuous sample: it maps to Kozmik and a feminine pitch register.
    const fade = ease((t - DEMO_ANALYSIS_START) / 0.6);
    return set(out, fade * (0.44 + 0.07 * s(t * 2.3) + 0.04 * s(t * 5.1 + 1)), 0.34 + 0.05 * s(t * 1.7),
      0.5 + 0.06 * s(t * 2.9), 0.46 + 0.07 * s(t * 3.7), 0.72 + 0.04 * s(t * 1.3), pitch);
  }
  if (t < 14) return set(out, 0.2 + 0.04 * s(t * 2), 0.4, 0.35, 0.2, 0.5, pitch);
  if (t < 20) {
    const ramp = ease((t - 14) / 1);
    return set(out, 0.2 + 0.52 * ramp + 0.06 * s(t * 3), 0.95, 0.3, 0.06, 0.14, pitch);
  }
  if (t < 26) return set(out, 0.66 + 0.06 * s(t * 2.6), 0.22, 0.95, 0.2, 0.38 + 0.32 * (0.5 + 0.5 * s((t - 20) * 1.05)), pitch);
  if (t < 32) return set(out, 0.58 + 0.06 * s(t * 3.4), 0.06, 0.28, 0.96, 0.9, pitch);
  if (t < 37) {
    return set(out, 0.62 + 0.14 * s(t * 1.9), 0.5 + 0.4 * s(t * 1.3), 0.5 + 0.4 * s(t * 1.7 + 2),
      0.5 + 0.4 * s(t * 2.3 + 4), 0.55 + 0.2 * s(t * 0.8), pitch);
  }
  if (t < 40) {
    const spike = Math.max(hit(t, 37.5), hit(t, 38.8));
    return set(out, 0.1 + 0.88 * spike, 0.75, 0.8, 0.9, 0.7, pitch);
  }
  if (t < 52) {
    const accent = 0.25 * hit((t - 40) % 2.4, 1.2);
    return set(out, 0.7 + 0.1 * s(t * 1.2) + accent, 0.6 + 0.3 * s(t * 0.7), 0.6 + 0.3 * s(t * 0.9 + 2),
      0.6 + 0.3 * s(t * 1.1 + 1), 0.55 + 0.15 * s(t * 0.5), pitch);
  }
  const calm = 1 - ease((t - 52) / 4);
  return set(out, 0.3 * calm, 0.3 * calm, 0.3 * calm, 0.25 * calm, 0.5, pitch);
}

/** Deterministic waveform derived from the synthetic features, for the analysis display. */
export function syntheticWave(t: number, f: AudioFeatures, out: Float32Array): void {
  const tau = Math.PI * 2;
  for (let i = 0; i < out.length; i++) {
    const time = t + (i / out.length) * 0.03;
    const grain = hash01(Math.floor(time * 9000)) * 2 - 1;
    out[i] = (f.level * (f.low * Math.sin(tau * 110 * time) + 0.7 * f.mid * Math.sin(tau * 620 * time + 1.3) + 0.45 * f.high * grain)) / 1.6;
  }
}
