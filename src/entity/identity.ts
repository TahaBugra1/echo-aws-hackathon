import { clamp01 } from '../audio/audioMath';
import type { EntityIdentity, VoiceProfile } from '../types';
import { FORM_VARIANTS } from './archetypes';
import { classifyArchetype, classifyForm } from './profile';
import { hashValues, mulberry32 } from './random';

const ONSETS = ['A', 'E', 'I', 'O', 'Ae', 'Au', 'El', 'Il', 'Or', 'La', 'Le', 'Li', 'Lu', 'Ma', 'Mi', 'Na', 'Ne', 'Ni', 'No', 'Nu', 'Ra', 'Ri', 'Sa', 'Se', 'Si', 'Ta', 'Te', 'Va', 'Ve', 'Vi', 'Ze', 'Ka', 'Ly', 'Sy', 'Ny'];
const MIDDLES = ['ra', 'ri', 're', 'la', 'li', 'lo', 'na', 'ni', 'no', 'sa', 'se', 'va', 'vi', 've', 'ma', 'mi', 'ru', 'lu', 'nu', 'ta', 'ti', 'ya', 'ly', 'ry'];
const ENDINGS = ['n', 'l', 's', 'r', 'ra', 'ris', 'lia', 'nel', 'vin', 'na', 'ya', 'sa', 've', 'ren', 'lis', 'mir'];

export function makeName(random: () => number): string {
  const pick = (list: readonly string[]) => list[Math.floor(random() * list.length) % list.length];
  const name = (pick(ONSETS) + pick(MIDDLES) + pick(ENDINGS)).replace(/(.)\1\1+/g, '$1$1');
  return name.charAt(0).toUpperCase() + name.slice(1).toLowerCase();
}

/** Two short Turkish descriptors of the most distinctive measured properties. */
export function describeProfile(p: VoiceProfile): string[] {
  const traits: [number, string][] = [
    [p.low - 0.38, 'Derin tonlar'],
    [p.mid - 0.42, 'Sıcak orta tını'],
    [Math.max(p.high - 0.28, p.brightness - 0.55), 'Parlak tını'],
    [p.energy - 0.5, 'Güçlü enerji'],
    [p.dynamics - 0.45, 'Dalgalı dinamik'],
    [p.pulse - 0.45, 'Keskin vurgular'],
    [p.continuity - 0.75, 'Kesintisiz akış'],
    [0.35 - p.energy, 'Yumuşak ses'],
  ];
  return traits.sort((a, b) => b[0] - a[0]).slice(0, 2).map(trait => trait[1]);
}

function sanitize(profile: VoiceProfile): VoiceProfile {
  const v = (x: number, fallback: number) => (Number.isFinite(x) ? clamp01(x) : fallback);
  return {
    energy: v(profile.energy, 0.4), dynamics: v(profile.dynamics, 0.3), pulse: v(profile.pulse, 0.3),
    low: v(profile.low, 1 / 3), mid: v(profile.mid, 1 / 3), high: v(profile.high, 1 / 3),
    brightness: v(profile.brightness, 0.5), continuity: v(profile.continuity, 0.6),
    pitch: Number.isFinite(profile.pitch) && profile.pitch > 0 ? profile.pitch : 0,
    pitched: v(profile.pitched, 0),
  };
}

/**
 * Builds the immutable identity. Archetype and form come from the profile; the
 * nonce gives every new entity its own seed, name and variant even for similar voices.
 */
export function createIdentity(profile: VoiceProfile, nonce: number): EntityIdentity {
  const clean = sanitize(profile);
  const archetype = classifyArchetype(clean);
  const form = classifyForm(clean);
  const seed = hashValues([clean.energy, clean.dynamics, clean.pulse, clean.low, clean.mid, clean.high, clean.brightness, clean.continuity, clean.pitch / 500], nonce);
  const random = mulberry32(seed);
  const name = makeName(random);
  const variants = FORM_VARIANTS[form];
  const variant = Math.floor(random() * variants.length) % variants.length;
  const structure = Object.freeze({
    asymmetry: 0.2 + 0.6 * random(),
    density: clamp01(0.25 + clean.high * 1.2 + 0.2 * random()),
    reach: clamp01(0.35 + 0.45 * clean.continuity + 0.2 * random()),
    curvature: clamp01(0.25 + clean.mid * 0.9 + 0.2 * random()),
    mass: clamp01(0.25 + clean.low * 0.9 + 0.2 * random()),
  });
  return Object.freeze({
    id: seed.toString(16).toUpperCase().padStart(8, '0').slice(0, 6),
    seed,
    archetype,
    form,
    variant,
    variantName: variants[variant],
    name,
    hueShift: (random() - 0.5) * 16,
    mirror: random() < 0.5 ? 1 : -1,
    tilt: (random() - 0.5) * 0.16,
    profile: Object.freeze(clean),
    structure,
    signature: Object.freeze(describeProfile(clean)),
  });
}
