import { describe, expect, it } from 'vitest';
import { FeatureShaper, createRawFrame, silentFeatures, type RawFrame } from '../audio/features';
import { DEMO_ANALYSIS_START, DEMO_DURATION, DEMO_NONCE, demoRaw } from '../demo/demoScript';
import { SHOWCASE, SHOWCASE_ANALYSIS_LIMIT, showcaseNonce, showcaseRaw } from '../demo/showcase';
import type { AudioFeatures, VoiceProfile } from '../types';
import { ARCHETYPE_ORDER } from './archetypes';
import { Evolution, EVOLUTION_CONFIG } from './evolution';
import { createIdentity } from './identity';
import { MorphologyEngine } from './morphology';
import { PROTOTYPES, classifyArchetype, classifyForm } from './profile';
import { EntitySession } from './session';

const TICK = 1 / 60;
const profile = (p: Partial<VoiceProfile>): VoiceProfile => ({
  energy: 0.4, dynamics: 0.4, pulse: 0.4, low: 0.34, mid: 0.33, high: 0.33, brightness: 0.5, continuity: 0.7, pitch: 0, pitched: 0, ...p,
});

function analyse(raw: (t: number, out: RawFrame) => void, nonce: number, start = 0, limit = 30): EntitySession {
  const session = new EntitySession(nonce);
  const shaper = new FeatureShaper();
  const frame = createRawFrame();
  const features = silentFeatures();
  for (let i = 1; i <= limit * 60 && session.stage !== 'emerging'; i++) {
    const t = i * TICK;
    if (t >= start) session.beginAnalysis();
    raw(t, frame);
    shaper.step(frame, TICK, features);
    session.step(features, TICK);
  }
  return session;
}

describe('arketip ve form eşlemesi', () => {
  it('her prototip kendi arketipine eşlenir', () => {
    for (const id of ARCHETYPE_ORDER) expect(classifyArchetype(profile(PROTOTYPES[id]))).toBe(id);
  });
  it('tipik konuşma, mırıldanma, ıslık, bağırma ve kesik sesler farklı arketiplere düşer', () => {
    expect(classifyArchetype(profile({ energy: 0.4, dynamics: 0.55, pulse: 0.5, low: 0.45, mid: 0.4, high: 0.15, brightness: 0.35, continuity: 0.7 }))).toBe('yanki');
    expect(classifyArchetype(profile({ energy: 0.3, dynamics: 0.1, pulse: 0.05, low: 0.55, mid: 0.35, high: 0.1, brightness: 0.25, continuity: 0.95 }))).toBe('gelgit');
    expect(classifyArchetype(profile({ energy: 0.35, dynamics: 0.2, pulse: 0.1, low: 0.1, mid: 0.4, high: 0.5, brightness: 0.85, continuity: 0.9 }))).toBe('kozmik');
    expect(classifyArchetype(profile({ energy: 0.82, dynamics: 0.5, pulse: 0.4, low: 0.5, mid: 0.4, high: 0.1, brightness: 0.4, continuity: 0.7 }))).toBe('firtina');
    expect(classifyArchetype(profile({ energy: 0.35, dynamics: 0.8, pulse: 0.7, low: 0.3, mid: 0.35, high: 0.35, brightness: 0.6, continuity: 0.5 }))).toBe('kivilcim');
  });
  it('ses perdesini forma eşler; belirsiz perde androjen formdur', () => {
    expect(classifyForm({ pitch: 118, pitched: 0.6 })).toBe('masculine');
    expect(classifyForm({ pitch: 215, pitched: 0.6 })).toBe('feminine');
    expect(classifyForm({ pitch: 162, pitched: 0.6 })).toBe('androgynous');
    expect(classifyForm({ pitch: 215, pitched: 0.05 })).toBe('androgynous');
    expect(classifyForm({ pitch: 0, pitched: 0 })).toBe('androgynous');
    expect(classifyForm({ pitch: NaN, pitched: 1 })).toBe('androgynous');
  });
});

describe('kimlik', () => {
  it('aynı profil ve nonce aynı kimliği, yeni nonce yeni tohumu verir', () => {
    const p = profile(PROTOTYPES.kozmik);
    const a = createIdentity(p, 7), b = createIdentity(p, 7), c = createIdentity(p, 8);
    expect(a).toEqual(b);
    expect(c.seed).not.toBe(a.seed);
    expect(c.archetype).toBe(a.archetype);
    expect(Object.isFrozen(a)).toBe(true);
    expect(Object.isFrozen(a.profile)).toBe(true);
    expect(a.name).toMatch(/^[A-Z][a-z]{2,}$/);
    expect(a.signature).toHaveLength(2);
  });
  it('geçersiz profil değerlerinde güvenli kalır', () => {
    const id = createIdentity(profile({ energy: NaN, pitch: Infinity, low: -3 }), 1);
    expect(ARCHETYPE_ORDER).toContain(id.archetype);
    expect(id.form).toBe('androgynous');
  });
});

describe('oturum, demo ve vitrin', () => {
  it('sessizlikte analiz ilerlemez', () => {
    const session = new EntitySession(1);
    session.beginAnalysis();
    for (let i = 0; i < 900; i++) session.step(silentFeatures(), TICK);
    expect(session.stage).toBe('analyzing');
    expect(session.analysis.progress).toBe(0);
  });
  it('demo analizi Kozmik ve feminen form üretir, yaklaşık 9,5 saniyede kilitlenir', () => {
    const session = analyse(demoRaw, DEMO_NONCE, DEMO_ANALYSIS_START, 20);
    expect(session.identity?.archetype).toBe('kozmik');
    expect(session.identity?.form).toBe('feminine');
    expect(session.analysis.elapsed).toBeGreaterThanOrEqual(8);
  });
  it('vitrindeki her ses profili hedef arketipine ve formuna eşlenir', () => {
    SHOWCASE.forEach((entry, index) => {
      const session = analyse((t, out) => showcaseRaw(entry, t, out), showcaseNonce(index), 0, SHOWCASE_ANALYSIS_LIMIT);
      expect(session.identity?.archetype, `${index}`).toBe(entry.archetype);
      expect(session.identity?.form, `${index}`).toBe(entry.pitch > 175 ? 'feminine' : entry.pitch < 150 ? 'masculine' : 'androgynous');
    });
  });
  it('demo boyunca kimlik sabit kalır ve evrim dört evreye ulaşır', () => {
    const session = new EntitySession(DEMO_NONCE);
    const shaper = new FeatureShaper();
    const frame = createRawFrame();
    const features: AudioFeatures = silentFeatures();
    let identity = null as typeof session.identity;
    const stages: number[] = [];
    let onsetsInTransientChapter = 0;
    for (let i = 1; i < DEMO_DURATION * 60; i++) {
      const t = i * TICK;
      if (t >= DEMO_ANALYSIS_START) session.beginAnalysis();
      shaper.step(demoRaw(t, frame), TICK, features);
      session.step(features, TICK);
      if (session.identity && !identity) identity = session.identity;
      if (identity) expect(session.identity).toBe(identity);
      const stage = session.evolution?.stage ?? 0;
      if (!stages.includes(stage)) stages.push(stage);
      if (t >= 37 && t < 40 && features.onset) onsetsInTransientChapter++;
    }
    expect(session.stage).toBe('alive');
    expect(stages).toEqual([0, 1, 2, 3]);
    expect(onsetsInTransientChapter).toBeGreaterThanOrEqual(2);
  });
});

describe('evrim ve canlı morfoloji', () => {
  const voiced = (p: Partial<AudioFeatures>): AudioFeatures => ({ ...silentFeatures(), level: 0.6, voiced: true, ...p });
  it('evreler yalnızca ileri gider; sessizlik evrim üretmez', () => {
    const evolution = new Evolution({ low: 0.3, mid: 0.4, high: 0.3 });
    for (let i = 0; i < 6000; i++) evolution.step(silentFeatures(), TICK);
    expect(evolution.stage).toBe(0);
    let previous = 0;
    for (let i = 0; i < 60 * 80; i++) {
      evolution.step(voiced({ low: 0.9, mid: 0.2, high: 0.1 }), TICK);
      expect(evolution.stage).toBeGreaterThanOrEqual(previous);
      previous = evolution.stage;
    }
    expect(evolution.stage).toBe(3);
    expect(evolution.experience).toBeGreaterThan(EVOLUTION_CONFIG.thresholds[3]);
    expect(evolution.affinity.low).toBeGreaterThan(0.6);
    expect(evolution.affinity.low).toBeLessThanOrEqual(1);
  });
  it('bas kütleyi, orta bant kıvrımı, tiz dallanmayı ayrı ayrı sürer', () => {
    const run = (p: Partial<AudioFeatures>) => {
      const engine = new MorphologyEngine();
      for (let i = 0; i < 180; i++) engine.step(voiced(p), TICK);
      return { ...engine.morph };
    };
    const bass = run({ low: 0.9, mid: 0.15, high: 0.05 });
    const mid = run({ low: 0.15, mid: 0.9, high: 0.1 });
    const high = run({ low: 0.05, mid: 0.2, high: 0.9 });
    expect(bass.mass).toBeGreaterThan(mid.mass + 0.4);
    expect(mid.curl).toBeGreaterThan(bass.curl + 0.4);
    expect(high.branching).toBeGreaterThan(bass.branching + 0.5);
    for (const m of [bass, mid, high]) for (const v of Object.values(m)) expect(Number.isFinite(v)).toBe(true);
  });
  it('geçici vurgu darbeyi anında açar, sonra söner; sessizlikte dinlenmeye döner', () => {
    const engine = new MorphologyEngine();
    engine.step(voiced({ transient: 1 }), TICK);
    expect(engine.morph.pulse).toBe(1);
    for (let i = 0; i < 240; i++) engine.step(silentFeatures(), TICK);
    expect(engine.morph.pulse).toBeLessThan(0.01);
    expect(engine.morph.energy).toBeLessThan(0.01);
  });
});
