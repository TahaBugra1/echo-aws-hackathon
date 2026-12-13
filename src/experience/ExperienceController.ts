import { AudioEngine } from '../audio/audioEngine';
import { FeatureShaper, copyFeatures, createRawFrame, silentFeatures } from '../audio/features';
import { DEMO_ANALYSIS_START, DEMO_DURATION, DEMO_NONCE, demoChapterAt, demoRaw, syntheticWave } from '../demo/demoScript';
import { SHOWCASE, SHOWCASE_ANALYSIS_LIMIT, SHOWCASE_EMERGENCE, SHOWCASE_SEGMENT, showcaseNonce, showcaseRaw } from '../demo/showcase';
import { MorphologyEngine } from '../entity/morphology';
import { randomNonce } from '../entity/random';
import { EntitySession } from '../entity/session';
import type { AudioFeatures, FrameState, MicStatus, SourceKind, UiSnapshot } from '../types';

const TICK = 1 / 60;
const MAX_CATCH_UP = 240;
export const WAVE_POINTS = 192;

/**
 * Owns the input sources (microphone, deterministic demo, archetype showcase),
 * the current entity session and the live morphology. The renderer pulls one
 * FrameState per animation frame; React subscribes to throttled UI snapshots.
 */
export class ExperienceController {
  private readonly audio: AudioEngine;
  private session: EntitySession;
  private readonly morphology = new MorphologyEngine();
  private readonly shaper = new FeatureShaper();
  private readonly raw = createRawFrame();
  private readonly silent = silentFeatures();
  readonly features: AudioFeatures = silentFeatures();
  readonly waveform = new Float32Array(WAVE_POINTS);
  private source: SourceKind = 'idle';
  private mic: MicStatus = { mode: 'off' };
  private pendingAnalysis = false;
  private clock = 0;
  private lastNow = -1;
  private sourceStart = 0;
  private ticks = 0;
  private showcaseIndex = -1;
  private demoFinished = false;
  private generation = 0;
  private sensitivity = 2.2;
  private reducedMotion = false;
  private dirty = false;
  private lastEmit = 0;
  private snapshot: UiSnapshot;
  private readonly listeners = new Set<() => void>();
  private readonly frameState: FrameState;

  constructor() {
    this.audio = new AudioEngine(state => this.onMic(state));
    this.session = new EntitySession(randomNonce());
    this.frameState = {
      time: 0, generation: 0, stage: 'seed', source: 'idle', identity: null,
      features: this.features, morph: this.morphology.morph,
      evolution: { stage: 0, growth: 0, affinity: { low: 1 / 3, mid: 1 / 3, high: 1 / 3 } },
      emergence: 0, analysis: 0, calibration: 0, preparing: false, waveform: this.waveform, showcase: false,
    };
    this.snapshot = this.buildSnapshot();
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  getSnapshot = (): UiSnapshot => this.snapshot;

  /** "Sesimle Başla", "Mikrofonu Başlat" and "Yeni Varlık Oluştur": a fresh session analysed from the microphone. */
  startVoice(): void {
    this.source = 'microphone';
    this.demoFinished = false;
    this.replaceSession(new EntitySession(randomNonce()));
    this.pendingAnalysis = true;
    if (this.audio.live) this.audio.recalibrate();
    else void this.audio.start();
    this.emit();
  }

  /** "Varlığımla Etkileşime Geç": the microphone drives the existing entity. No new analysis. */
  interact(): void {
    if (!this.session.identity) { this.startVoice(); return; }
    this.source = 'microphone';
    this.pendingAnalysis = false;
    if (!this.audio.active) void this.audio.start();
    this.emit();
  }

  stopMicrophone(): void {
    this.audio.stop();
    this.mic = { mode: 'off' };
    this.pendingAnalysis = false;
    if (this.source === 'microphone') this.source = 'idle';
    if (this.session.stage === 'analyzing') this.replaceSession(new EntitySession(randomNonce()));
    this.emit();
  }

  startDemo(): void {
    this.prepareSynthetic('demo');
    this.replaceSession(new EntitySession(DEMO_NONCE));
    this.emit();
  }

  startShowcase(): void {
    this.prepareSynthetic('showcase');
    this.showcaseIndex = -1;
    this.emit();
  }

  /** Stops whichever source runs. A stopped demo keeps a finished entity; an unfinished analysis is discarded. */
  stop(): void {
    if (this.source === 'microphone' || this.audio.active) { this.stopMicrophone(); return; }
    if (this.source === 'showcase') { this.source = 'idle'; this.showcaseIndex = -1; this.replaceSession(new EntitySession(randomNonce())); }
    else if (this.source === 'demo') {
      this.source = 'idle';
      if (!this.session.identity) this.replaceSession(new EntitySession(randomNonce()));
      else this.demoFinished = true;
    }
    this.emit();
  }

  reset(): void {
    this.audio.stop();
    this.mic = { mode: 'off' };
    this.source = 'idle';
    this.pendingAnalysis = false;
    this.demoFinished = false;
    this.showcaseIndex = -1;
    this.replaceSession(new EntitySession(randomNonce()));
    this.emit();
  }

  setSensitivity(value: number): void {
    if (!Number.isFinite(value)) return;
    this.sensitivity = Math.max(0.5, Math.min(5, value));
    this.audio.setSensitivity(this.sensitivity);
    this.emit();
  }

  recalibrate(): void { this.audio.recalibrate(); }
  setReducedMotion(value: boolean): void { this.reducedMotion = value; }
  dispose(): void { this.audio.stop(); this.listeners.clear(); }

  frame(now: number): FrameState {
    const dt = this.lastNow < 0 ? 0 : Math.min(0.1, Math.max(0, (now - this.lastNow) / 1000));
    this.lastNow = now;
    if (this.source === 'demo' || this.source === 'showcase') this.advanceSynthetic(now);
    else if (this.source === 'microphone') this.advanceMicrophone(now, dt);
    else { copyFeatures(this.silent, this.features); this.waveform.fill(0); this.advance(this.silent, dt); }

    const s = this.session, f = this.frameState;
    f.time = this.clock;
    f.generation = this.generation;
    f.stage = s.stage;
    f.source = this.source;
    f.identity = s.identity;
    f.emergence = s.stage === 'alive' ? 1 : s.emergence;
    f.analysis = s.analysis.progress;
    f.preparing = this.source === 'microphone' && (this.mic.mode === 'permission' || this.mic.mode === 'calibrating');
    f.calibration = this.mic.mode === 'calibrating' ? this.audio.calibrationProgress(now) : 0;
    f.showcase = this.source === 'showcase';
    if (s.evolution) s.evolution.view(f.evolution);
    else { f.evolution.stage = 0; f.evolution.growth = 0; }
    if (this.dirty || now - this.lastEmit > 120) { this.lastEmit = now; this.dirty = false; this.emitIfChanged(); }
    return f;
  }

  private advance(f: AudioFeatures, dt: number): void {
    this.clock += dt;
    const event = this.session.step(f, dt);
    if (event) this.dirty = true;
    if (event === 'identity' && this.session.identity) this.morphology.setReference(this.session.identity.profile.brightness);
    this.morphology.step(f, dt, this.reducedMotion);
  }

  private advanceMicrophone(now: number, dt: number): void {
    this.audio.pitchTracking = this.session.stage === 'analyzing';
    this.audio.sample(now);
    if (this.audio.live) {
      copyFeatures(this.audio.features, this.features);
      this.audio.fillWaveform(this.waveform);
    } else {
      copyFeatures(this.silent, this.features);
      this.waveform.fill(0);
    }
    this.advance(this.features, dt);
  }

  private prepareSynthetic(kind: 'demo' | 'showcase'): void {
    this.audio.stop();
    this.mic = { mode: 'off' };
    this.pendingAnalysis = false;
    this.demoFinished = false;
    this.source = kind;
    this.sourceStart = this.lastNow < 0 ? performance.now() : this.lastNow;
    this.ticks = 0;
    this.clock = 0;
    this.morphology.reset();
    this.shaper.reset(this.features);
  }

  /** Fixed 60 Hz steps on the source clock keep the demo identical across frame rates. */
  private advanceSynthetic(now: number): void {
    let target = Math.floor((now - this.sourceStart) / 1000 / TICK);
    if (target - this.ticks > MAX_CATCH_UP) {
      // The tab was hidden: pause the script instead of fast-forwarding through it.
      this.sourceStart += (target - this.ticks - MAX_CATCH_UP) * TICK * 1000;
      target = this.ticks + MAX_CATCH_UP;
    }
    while (this.ticks < target && (this.source === 'demo' || this.source === 'showcase')) {
      this.ticks++;
      if (this.source === 'demo') this.demoStep(this.ticks * TICK);
      else this.showcaseStep(this.ticks * TICK);
    }
    syntheticWave(this.ticks * TICK, this.features, this.waveform);
  }

  private demoStep(t: number): void {
    if (t >= DEMO_DURATION) {
      this.source = 'idle';
      this.demoFinished = true;
      this.dirty = true;
      return;
    }
    if (t >= DEMO_ANALYSIS_START && this.session.stage === 'seed') { this.session.beginAnalysis(); this.dirty = true; }
    demoRaw(t, this.raw);
    this.shaper.step(this.raw, TICK, this.features);
    this.advance(this.features, TICK);
  }

  private showcaseStep(t: number): void {
    const index = Math.floor(t / SHOWCASE_SEGMENT);
    if (index >= SHOWCASE.length) {
      this.source = 'idle';
      this.showcaseIndex = -1;
      this.replaceSession(new EntitySession(randomNonce()));
      this.dirty = true;
      return;
    }
    if (index !== this.showcaseIndex) this.beginShowcaseSegment(index);
    showcaseRaw(SHOWCASE[index], SHOWCASE_ANALYSIS_LIMIT + t - index * SHOWCASE_SEGMENT, this.raw);
    this.shaper.step(this.raw, TICK, this.features);
    this.advance(this.features, TICK);
  }

  /** Runs the segment's synthetic analysis through the real session code, then lets it emerge live. */
  private beginShowcaseSegment(index: number): void {
    this.showcaseIndex = index;
    const session = new EntitySession(showcaseNonce(index), SHOWCASE_EMERGENCE);
    const shaper = new FeatureShaper(), features = silentFeatures(), raw = createRawFrame();
    session.beginAnalysis();
    for (let i = 1; i <= SHOWCASE_ANALYSIS_LIMIT * 60 && session.stage === 'analyzing'; i++) {
      shaper.step(showcaseRaw(SHOWCASE[index], i * TICK, raw), TICK, features);
      session.step(features, TICK);
    }
    this.replaceSession(session);
    if (session.identity) this.morphology.setReference(session.identity.profile.brightness);
    this.dirty = true;
  }

  private replaceSession(session: EntitySession): void {
    this.session = session;
    this.generation++;
    this.dirty = true;
  }

  private onMic(state: MicStatus): void {
    this.mic = state;
    if (state.mode === 'live' && this.pendingAnalysis && this.source === 'microphone') {
      this.pendingAnalysis = false;
      this.session.beginAnalysis();
    }
    if (state.mode === 'error') {
      this.pendingAnalysis = false;
      if (this.source === 'microphone') this.source = 'idle';
      if (this.session.stage === 'analyzing') this.replaceSession(new EntitySession(randomNonce()));
    }
    this.emit();
  }

  private buildSnapshot(): UiSnapshot {
    const s = this.session;
    const t = this.ticks * TICK;
    return {
      source: this.source,
      mic: this.mic.mode,
      micMessage: this.mic.message ?? '',
      stage: s.stage,
      identity: s.identity,
      revealed: s.stage === 'alive' || (s.stage === 'emerging' && s.emergence >= 0.78),
      evolutionStage: s.evolution?.stage ?? 0,
      analysisPercent: Math.round(s.analysis.progress * 100),
      analysisSeconds: Math.min(8, Math.floor(s.analysis.elapsed)),
      calibrationPercent: Math.round(this.audio.calibrationProgress(performance.now()) * 100),
      hearing: this.features.voiced,
      pendingAnalysis: this.pendingAnalysis,
      demoChapter: this.source === 'demo' || (this.demoFinished && this.source === 'idle') ? demoChapterAt(Math.min(t, DEMO_DURATION)) : -1,
      demoSecond: Math.floor(Math.min(t, DEMO_DURATION)),
      demoFinished: this.demoFinished,
      showcaseIndex: this.source === 'showcase' ? this.showcaseIndex : -1,
      sensitivity: this.sensitivity,
    };
  }

  private emitIfChanged(): void {
    const next = this.buildSnapshot(), current = this.snapshot;
    for (const key of Object.keys(next) as (keyof UiSnapshot)[]) {
      if (next[key] !== current[key]) { this.snapshot = next; this.notify(); return; }
    }
  }

  private emit(): void {
    this.snapshot = this.buildSnapshot();
    this.notify();
  }

  private notify(): void {
    for (const listener of this.listeners) listener();
  }
}
