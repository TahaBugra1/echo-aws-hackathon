export type ArchetypeId = 'kozmik' | 'gelgit' | 'firtina' | 'yanki' | 'kivilcim';

/** Visual body form chosen from the voice's pitch register. An artistic mapping, not a claim about the speaker. */
export type FigureForm = 'feminine' | 'masculine' | 'androgynous';

/** Calibrated features of one analysis frame. All values except pitch are normalized to 0–1. */
export interface AudioFeatures {
  level: number;      // smoothed RMS intensity above the ambient gate
  low: number;        // ≈40–250 Hz energy above its calibrated floor
  mid: number;        // ≈250–2000 Hz
  high: number;       // ≈2–9 kHz
  centroid: number;   // spectral centroid on a logarithmic frequency scale
  transient: number;  // decaying onset strength
  sustain: number;    // slow envelope of the level
  pitch: number;      // fundamental frequency in Hz, 0 when not clearly periodic
  voiced: boolean;    // hysteresis gate: sound is present
  onset: boolean;     // an onset fired on this frame
}

export type MicMode = 'off' | 'permission' | 'calibrating' | 'live' | 'error';
export interface MicStatus { mode: MicMode; message?: string }
export type SourceKind = 'idle' | 'microphone' | 'demo' | 'showcase';
export type EntityStage = 'seed' | 'analyzing' | 'emerging' | 'alive';
export type EvolutionStage = 0 | 1 | 2 | 3;

/** Summary of the initial voice sample. Shares (low/mid/high) sum to one. */
export interface VoiceProfile {
  energy: number;
  dynamics: number;
  pulse: number;
  low: number;
  mid: number;
  high: number;
  brightness: number;
  continuity: number;
  pitch: number;      // median fundamental frequency in Hz (0 = unknown)
  pitched: number;    // share of voiced frames with a clear pitch
}

export interface EntityStructure { asymmetry: number; density: number; reach: number; curvature: number; mass: number }

/** Locked once the initial analysis completes. Never reassigned for the same session. */
export interface EntityIdentity {
  readonly id: string;
  readonly seed: number;
  readonly archetype: ArchetypeId;
  readonly form: FigureForm;
  readonly variant: number;
  readonly variantName: string;
  readonly name: string;
  readonly hueShift: number;
  readonly mirror: 1 | -1;
  readonly tilt: number;
  readonly profile: Readonly<VoiceProfile>;
  readonly structure: Readonly<EntityStructure>;
  readonly signature: readonly string[];
}

/** Live body parameters derived from the current sound. */
export interface Morphology {
  energy: number;     // RMS → overall motion and light
  mass: number;       // low band → thickness, central mass
  spread: number;     // low band + sustain → membranes open wider
  curl: number;       // mid band → curvature
  sway: number;       // centroid shift (−1…1) → direction of hair and tendrils
  reach: number;      // sustained energy → length of extensions
  branching: number;  // high band → branching structures
  shimmer: number;    // high band + onsets → fine filament activity
  pulse: number;      // transients → structural expansion
  deform: number;     // mid band + transients → deformation strength
  flow: number;       // accumulated motion phase
}

export interface EvolutionView {
  stage: EvolutionStage;
  growth: number;
  affinity: { low: number; mid: number; high: number };
}

export interface FrameState {
  time: number;
  generation: number;
  stage: EntityStage;
  source: SourceKind;
  identity: EntityIdentity | null;
  features: AudioFeatures;
  morph: Morphology;
  evolution: EvolutionView;
  emergence: number;
  analysis: number;
  calibration: number;
  preparing: boolean;
  waveform: Float32Array;
  showcase: boolean;
}

export interface UiSnapshot {
  source: SourceKind;
  mic: MicMode;
  micMessage: string;
  stage: EntityStage;
  identity: EntityIdentity | null;
  revealed: boolean;
  evolutionStage: EvolutionStage;
  analysisPercent: number;
  analysisSeconds: number;
  calibrationPercent: number;
  hearing: boolean;
  pendingAnalysis: boolean;
  demoChapter: number;
  demoSecond: number;
  demoFinished: boolean;
  showcaseIndex: number;
  sensitivity: number;
}
