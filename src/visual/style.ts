import type { EntityIdentity, FigureForm } from '../types';

export type HairStyle = 'flow' | 'wind' | 'swept' | 'spiky' | 'short' | 'crest' | 'float' | 'hood';
export type Accessory = 'diadem' | 'crown' | 'fins' | 'horns' | 'halo' | 'markings';
export type Gaze = 'glow' | 'closed' | 'calm';

export interface FigureStyle {
  form: FigureForm;
  masculinity: number;   // 0 feminine … 1 masculine; shapes skull, jaw, neck and shoulders
  hair: HairStyle;
  accessory: Accessory;
  gaze: Gaze;
  headTilt: number;      // radians, negative looks upward
}

interface Variant { hair: HairStyle; accessory: Accessory; gaze: Gaze; tilt: number }

/** One entry per FORM_VARIANTS name (Akış, Taç, Rüzgâr / Yele, Diken, Hale / Ay Sırtı, Süzülen). */
const VARIANTS: Record<FigureForm, readonly Variant[]> = {
  feminine: [
    { hair: 'flow', accessory: 'diadem', gaze: 'closed', tilt: -0.2 },
    { hair: 'float', accessory: 'crown', gaze: 'calm', tilt: -0.12 },
    { hair: 'wind', accessory: 'fins', gaze: 'glow', tilt: -0.06 },
  ],
  masculine: [
    { hair: 'swept', accessory: 'markings', gaze: 'glow', tilt: -0.1 },
    { hair: 'spiky', accessory: 'horns', gaze: 'glow', tilt: -0.04 },
    { hair: 'short', accessory: 'halo', gaze: 'calm', tilt: -0.16 },
  ],
  androgynous: [
    { hair: 'crest', accessory: 'markings', gaze: 'glow', tilt: -0.08 },
    { hair: 'float', accessory: 'halo', gaze: 'glow', tilt: -0.14 },
  ],
};

const MASCULINITY: Record<FigureForm, number> = { feminine: 0.08, androgynous: 0.5, masculine: 0.95 };

export function figureStyle(identity: EntityIdentity): FigureStyle {
  const variants = VARIANTS[identity.form];
  const v = variants[identity.variant % variants.length];
  let hair = v.hair;
  // A jellyfish hood is the signature Gelgit feminine silhouette.
  if (identity.archetype === 'gelgit' && identity.form === 'feminine' && identity.variant === 0) hair = 'hood';
  return {
    form: identity.form,
    masculinity: MASCULINITY[identity.form],
    hair,
    accessory: identity.archetype === 'gelgit' && v.accessory === 'diadem' ? 'fins' : v.accessory,
    gaze: v.gaze,
    headTilt: v.tilt + identity.tilt * 0.5,
  };
}
