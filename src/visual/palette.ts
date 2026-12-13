import type { ArchetypeId } from '../types';

export type HSL = readonly [number, number, number];

export interface PaletteSpec {
  core: HSL; halo: HSL; root: HSL; mid: HSL; tip: HSL; skin: HSL; rim: HSL; rim2: HSL; accent: HSL; hair: HSL; hairTip: HSL;
}

const SPECS: Record<ArchetypeId, PaletteSpec> = {
  kozmik: { core: [292, 100, 97], halo: [286, 100, 72], root: [302, 100, 84], mid: [268, 92, 56], tip: [232, 92, 40], skin: [258, 62, 13],
    rim: [196, 100, 74], rim2: [276, 100, 76], accent: [312, 100, 76], hair: [262, 100, 72], hairTip: [204, 100, 76] },
  gelgit: { core: [182, 100, 96], halo: [186, 100, 66], root: [174, 100, 84], mid: [194, 94, 50], tip: [222, 92, 36], skin: [214, 70, 12],
    rim: [176, 100, 70], rim2: [204, 100, 72], accent: [160, 100, 72], hair: [190, 100, 66], hairTip: [168, 100, 76] },
  firtina: { core: [286, 100, 97], halo: [280, 100, 70], root: [296, 100, 82], mid: [276, 96, 52], tip: [256, 92, 34], skin: [268, 66, 11],
    rim: [290, 100, 78], rim2: [228, 100, 76], accent: [206, 100, 84], hair: [282, 100, 70], hairTip: [236, 100, 80] },
  yanki: { core: [236, 100, 97], halo: [246, 100, 74], root: [258, 100, 84], mid: [246, 90, 58], tip: [226, 92, 38], skin: [236, 62, 12],
    rim: [214, 100, 76], rim2: [266, 100, 78], accent: [276, 100, 80], hair: [240, 100, 74], hairTip: [206, 100, 80] },
  kivilcim: { core: [48, 100, 96], halo: [36, 100, 66], root: [46, 100, 80], mid: [24, 100, 55], tip: [304, 82, 42], skin: [8, 58, 11],
    rim: [40, 100, 70], rim2: [14, 100, 66], accent: [296, 96, 70], hair: [30, 100, 62], hairTip: [50, 100, 78] },
};

const NEUTRAL: PaletteSpec = { ...SPECS.kozmik };

export interface Palette {
  hue: number;
  c: Readonly<PaletteSpec>;                       // hue-shifted base colours for custom gradients
  core: HSL; halo: HSL; accent: HSL; spark: HSL; rimHsl: HSL; hairHsl: HSL;
  body0: string; body1: string; body2: string;   // membrane gradient root → tip
  back0: string; back1: string;                   // far, dimmer membranes
  fold: string;
  rim: string; rimSoft: string; vein: string;
  tendril: string; tendrilTip: string; line: string;
  skinTop: string; skinMid: string; skinLow: string; skinEnd: string;
  hair: string; hairTip: string; hairFade: string; hairLock: string;
  css: string;
}

export const hsla = (c: HSL, a: number, dl = 0, dh = 0): string =>
  `hsla(${Math.round(c[0] + dh)},${c[1]}%,${Math.max(0, Math.min(100, c[2] + dl))}%,${a})`;
const shift = (c: HSL, h: number): HSL => [c[0] + h, c[1], c[2]];

export function createPalette(archetype: ArchetypeId | null, hueShift = 0): Palette {
  const base = archetype ? SPECS[archetype] : NEUTRAL;
  const s = (c: HSL) => shift(c, hueShift);
  const p = { core: s(base.core), halo: s(base.halo), root: s(base.root), mid: s(base.mid), tip: s(base.tip), skin: s(base.skin),
    rim: s(base.rim), rim2: s(base.rim2), accent: s(base.accent), hair: s(base.hair), hairTip: s(base.hairTip) };
  return {
    hue: p.mid[0],
    c: p,
    core: p.core, halo: p.halo, accent: p.accent, spark: [p.rim[0], 100, 88], rimHsl: p.rim, hairHsl: p.hair,
    body0: hsla(p.root, 0.92), body1: hsla(p.mid, 0.58), body2: hsla(p.tip, 0.16),
    back0: hsla(p.mid, 0.34, -8), back1: hsla(p.tip, 0.08, -10),
    fold: hsla(p.skin, 0.55, -4),
    rim: hsla(p.rim, 1), rimSoft: hsla(p.rim2, 1), vein: hsla(p.rim, 1, 8, 8),
    tendril: hsla(p.mid, 0.8, 14), tendrilTip: hsla(p.rim, 0), line: hsla(p.rim, 1, 12),
    skinTop: hsla(p.skin, 0.97, 4), skinMid: hsla(p.skin, 0.94), skinLow: hsla(p.skin, 0.55, -2), skinEnd: hsla(p.skin, 0, -4),
    hair: hsla(p.hair, 1), hairTip: hsla(p.hairTip, 1), hairFade: hsla(p.hairTip, 0), hairLock: hsla(p.hair, 0.3, -16),
    css: hsla(p.rim2, 1),
  };
}

// Soft radial light sprites, rendered once per colour and reused with drawImage.
const sprites = new Map<string, HTMLCanvasElement>();
export function sprite(color: HSL, hard = false): HTMLCanvasElement {
  const key = `${color[0] | 0},${color[1]},${color[2]},${hard ? 1 : 0}`;
  let canvas = sprites.get(key);
  if (canvas) return canvas;
  canvas = document.createElement('canvas');
  canvas.width = canvas.height = 96;
  const g = canvas.getContext('2d')!;
  const gradient = g.createRadialGradient(48, 48, 0, 48, 48, 48);
  const [h, s, l] = color;
  const stop = (at: number, alpha: number, dl = 0) => gradient.addColorStop(at, `hsla(${h | 0},${s}%,${Math.min(100, l + dl)}%,${alpha})`);
  if (hard) { stop(0, 1, 30); stop(0.12, 0.95, 18); stop(0.3, 0.45); stop(0.6, 0.1); stop(1, 0); }
  else { stop(0, 1); stop(0.18, 0.62); stop(0.42, 0.2); stop(0.7, 0.05); stop(1, 0); }
  g.fillStyle = gradient;
  g.fillRect(0, 0, 96, 96);
  sprites.set(key, canvas);
  return canvas;
}

export function drawSprite(ctx: CanvasRenderingContext2D, image: HTMLCanvasElement, x: number, y: number, radius: number, alpha: number): void {
  if (alpha <= 0.004 || radius <= 0) return;
  ctx.globalAlpha = Math.min(1, alpha);
  ctx.drawImage(image, x - radius, y - radius, radius * 2, radius * 2);
}
