import { mulberry32 } from '../entity/random';
import type { ArchetypeId, Morphology } from '../types';
import { HAIRLINE, HEAD_N, NAPE, headX, headY, type Rig } from './figure';
import { drawSprite, hsla, sprite, type Palette } from './palette';
import { outline, S, shapeTaper, spline, splinePoint, strand, traceFlow, type Detail, type FlowSpec } from './primitives';
import type { HairStyle } from './style';

/**
 * Hair made of light: a volume over the skull plus locks that flow into space.
 * Locks are integrated strands pulled toward a style direction (gravity, wind,
 * buoyancy, flame) and bent by the live morphology.
 */
interface StyleSpec {
  locks: number; strands: number;
  from: number; to: number;                 // scalp range: 0 = front hairline, 1 = nape
  len: readonly [number, number];
  width: readonly [number, number];
  target: number; pull: number; lift: number;
  wave: number; freq: number; taper: number;
  cap: number;                              // volume over the skull
  fringe: number;                           // how far the hair falls over the forehead
}

const STYLES: Record<HairStyle, StyleSpec> = {
  flow: { locks: 16, strands: 26, from: 0.04, to: 0.98, len: [1.5, 2.5], width: [0.06, 0.11], target: 1.85, pull: 1.6, lift: 0.18, wave: 0.2, freq: 1.2, taper: 0.8, cap: 0.06, fringe: 0.15 },
  wind: { locks: 15, strands: 28, from: 0, to: 0.92, len: [1.4, 2.4], width: [0.05, 0.1], target: 2.95, pull: 1.5, lift: 0.28, wave: 0.32, freq: 1.5, taper: 0.9, cap: 0.06, fringe: 0.1 },
  float: { locks: 15, strands: 28, from: 0, to: 0.9, len: [1.1, 2.1], width: [0.05, 0.1], target: -2.25, pull: 1.1, lift: 0.5, wave: 0.38, freq: 1.0, taper: 0.85, cap: 0.055, fringe: 0 },
  swept: { locks: 13, strands: 20, from: 0, to: 0.72, len: [0.55, 1.0], width: [0.06, 0.1], target: 3.45, pull: 1.7, lift: 0.32, wave: 0.14, freq: 1.0, taper: 1.0, cap: 0.08, fringe: 0 },
  spiky: { locks: 12, strands: 12, from: 0, to: 0.78, len: [0.32, 0.68], width: [0.05, 0.085], target: -2.35, pull: 0.9, lift: 0.95, wave: 0.07, freq: 1.0, taper: 1.6, cap: 0.065, fringe: 0 },
  short: { locks: 10, strands: 12, from: 0, to: 0.82, len: [0.16, 0.32], width: [0.05, 0.07], target: 3.3, pull: 1.2, lift: 0.4, wave: 0.05, freq: 1.0, taper: 1.2, cap: 0.06, fringe: 0 },
  crest: { locks: 13, strands: 14, from: 0.12, to: 0.62, len: [0.6, 1.3], width: [0.05, 0.09], target: -2.6, pull: 1.0, lift: 1.0, wave: 0.2, freq: 1.2, taper: 1.15, cap: 0.035, fringe: 0 },
  hood: { locks: 12, strands: 18, from: 0.55, to: 1.0, len: [1.6, 2.8], width: [0.025, 0.05], target: 1.75, pull: 1.4, lift: 0.1, wave: 0.42, freq: 1.4, taper: 0.7, cap: 0.17, fringe: 0.05 },
};

interface Lock { s: number; len: number; width: number; curl: number; phase: number; freq: number; lift: number }

let cacheKey = '';
let locks: Lock[] = [];
let strands: Lock[] = [];

function build(seed: number, style: HairStyle): void {
  const key = `${seed}:${style}`;
  if (key === cacheKey) return;
  cacheKey = key;
  const sp = STYLES[style], random = mulberry32(seed ^ 0x4a1f);
  const make = (count: number, thin: boolean): Lock[] => Array.from({ length: count }, (_, i) => {
    const t = count > 1 ? i / (count - 1) : 0.5;
    return {
      s: sp.from + (sp.to - sp.from) * Math.min(1, Math.max(0, t + (random() - 0.5) * 0.08)),
      len: sp.len[0] + (sp.len[1] - sp.len[0]) * (thin ? 0.4 + 0.6 * random() : random()),
      width: thin ? 0 : sp.width[0] + (sp.width[1] - sp.width[0]) * random(),
      curl: (random() - 0.5) * 2,
      phase: random() * Math.PI * 2,
      freq: 0.75 + 0.5 * random(),
      lift: 0.6 + 0.8 * random(),
    };
  });
  locks = make(sp.locks, false);
  strands = make(sp.strands, true);
}

const A = { x: 0, y: 0 }, B = { x: 0, y: 0 };
const FLOW: FlowSpec = { x: 0, y: 0, angle: 0, length: 1, segments: 18, target: 0, pull: 0, curl: 0, wave: 0, waveFreq: 1, phase: 0 };

/** Scalp point at s (0 = front hairline … 1 = nape), head-local, and the backward tangent angle. */
function scalp(rig: Rig, s: number, out: { x: number; y: number }): number {
  const f = HAIRLINE + Math.min(1.02, Math.max(-0.1, s)) * (NAPE - HAIRLINE);
  const i = Math.max(HAIRLINE - 1, Math.min(NAPE, Math.floor(f)));
  splinePoint(rig.local, HEAD_N, i, f - i, out);
  const f2 = Math.min(HEAD_N - 1.001, f + 0.15), i2 = Math.floor(f2);
  splinePoint(rig.local, HEAD_N, i2, f2 - i2, B);
  return Math.atan2(B.y - out.y, B.x - out.x);
}

export interface HairPaint { flame: boolean; stars: boolean; turbulence: number; drift: number }

export function hairPaint(archetype: ArchetypeId): HairPaint {
  return {
    flame: archetype === 'kivilcim',
    stars: archetype === 'kozmik',
    turbulence: archetype === 'firtina' ? 1.8 : archetype === 'gelgit' ? 1.15 : 1,
    drift: archetype === 'gelgit' ? 0.6 : archetype === 'firtina' ? 1.6 : 1,
  };
}

function setFlow(rig: Rig, sp: StyleSpec, lock: Lock, morph: Morphology, time: number, unfold: number, paint: HairPaint, segments: number): void {
  const tangent = scalp(rig, lock.s, A);
  FLOW.x = headX(rig, A.x, A.y);
  FLOW.y = headY(rig, A.x, A.y);
  FLOW.angle = tangent + rig.ha + sp.lift * lock.lift;
  FLOW.length = lock.len * (0.78 + 0.5 * morph.reach + 0.12 * morph.pulse) * unfold;
  FLOW.segments = segments;
  if (paint.flame) {
    FLOW.target = -Math.PI / 2 - 0.45 + morph.sway * 0.35;
    FLOW.pull = 2.6;
    FLOW.wave = 0.22 + 0.3 * morph.energy;
    FLOW.waveFreq = 1.6 * lock.freq;
    FLOW.phase = time * (5 + 4 * morph.energy) + lock.phase;
    FLOW.length *= 0.8 + 0.25 * Math.sin(time * 9 + lock.phase * 3) * (0.3 + morph.energy);
  } else {
    FLOW.target = sp.target + morph.sway * 0.55;
    FLOW.pull = sp.pull;
    FLOW.wave = sp.wave * paint.turbulence * (0.6 + 0.9 * morph.energy + 0.5 * morph.deform);
    FLOW.waveFreq = sp.freq * lock.freq;
    FLOW.phase = morph.flow * 1.05 * paint.drift + lock.phase;
  }
  FLOW.curl = lock.curl * (0.2 + 1.5 * morph.curl);
}

/** Locks behind the body and head. */
export function drawHairBack(ctx: CanvasRenderingContext2D, rig: Rig, seed: number, style: HairStyle, pal: Palette, morph: Morphology,
  d: Detail, time: number, unfold: number, paint: HairPaint, quality: number): void {
  if (d.alpha < 0.01 || unfold <= 0.01) return;
  build(seed, style);
  const sp = STYLES[style];
  const segments = quality > 1 ? 22 : 14;
  const root = paint.flame ? hsla(pal.c.core, 0.95) : pal.hair;
  const mid = paint.flame ? hsla(pal.c.halo, 0.7) : pal.hairTip;
  const fade = paint.flame ? hsla(pal.c.tip, 0) : pal.hairFade;
  ctx.globalCompositeOperation = 'lighter';
  const lockCount = quality > 0 ? locks.length : Math.ceil(locks.length * 0.6);
  for (let i = 0; i < lockCount; i++) {
    const lock = locks[i];
    setFlow(rig, sp, lock, morph, time, unfold, paint, segments);
    traceFlow(FLOW);
    shapeTaper(lock.width * (1 + 0.3 * morph.mass), paint.flame ? 1.5 : sp.taper);
    const n = S.n;
    const g = ctx.createLinearGradient(S.x[0], S.y[0], S.x[n], S.y[n]);
    g.addColorStop(0, root);
    g.addColorStop(0.55, mid);
    g.addColorStop(1, fade);
    ctx.fillStyle = g;
    ctx.globalAlpha = d.alpha * 0.5;
    outline(ctx);
    ctx.fill();
    ctx.beginPath();
    strand(ctx, 0.35);
    strand(ctx, -0.45);
    ctx.strokeStyle = g;
    ctx.lineWidth = d.px * 0.9;
    ctx.globalAlpha = d.alpha * 0.75;
    ctx.stroke();
    if (paint.stars && i % 3 === 0) drawSprite(ctx, sprite(pal.spark), S.x[n], S.y[n], d.px * (3 + 5 * morph.shimmer), d.alpha * (0.4 + 0.5 * morph.shimmer));
  }
  const strandCount = quality > 1 ? strands.length : Math.ceil(strands.length * 0.5);
  ctx.beginPath();
  for (let i = 0; i < strandCount; i++) {
    setFlow(rig, sp, strands[i], morph, time + 0.3, unfold, paint, segments);
    traceFlow(FLOW);
    strand(ctx, 0);
  }
  const sg = ctx.createLinearGradient(rig.hx, rig.hy - 0.4, rig.hx - 0.6, rig.hy + 2.2);
  sg.addColorStop(0, mid);
  sg.addColorStop(1, fade);
  ctx.strokeStyle = sg;
  ctx.lineWidth = d.px * 0.7;
  ctx.globalAlpha = d.alpha * 0.55;
  ctx.stroke();
  ctx.globalCompositeOperation = 'source-over';
}

// Inner hairline: front hairline → temple → above the ear → behind the ear → nape (head-local).
const HAIRLINE_IN = Float32Array.of(0.31, -0.395, 0.235, -0.335, 0.15, -0.27, 0.085, -0.18, 0.035, -0.11, -0.06, -0.125, -0.15, -0.045, -0.2, 0.13, -0.265, 0.27);
const CAP_N = 9;
const OUT = new Float32Array(CAP_N * 2), IN = new Float32Array(CAP_N * 2), MID = new Float32Array(CAP_N * 2);

/** Hair volume over the skull, drawn after the head in head-local space. */
export function drawHairCap(ctx: CanvasRenderingContext2D, rig: Rig, style: HairStyle, pal: Palette, morph: Morphology, d: Detail,
  time: number, paint: HairPaint): void {
  if (d.alpha < 0.01) return;
  const sp = STYLES[style], hood = style === 'hood';
  for (let k = 0; k < CAP_N; k++) {
    const s = k / (CAP_N - 1);
    const tangent = scalp(rig, hood ? -0.08 + s * 1.12 : s, A);
    const nx = -Math.sin(tangent), ny = Math.cos(tangent);
    const ripple = hood ? 0.025 * Math.sin(s * 14 - morph.flow * 2) * (0.5 + morph.deform) : 0;
    const t = sp.cap * (0.3 + 0.7 * Math.sin(Math.PI * Math.min(1, s * 1.12))) * (1 + 0.25 * morph.mass + 0.15 * morph.pulse) + ripple;
    const flick = paint.flame ? 0.03 * Math.sin(time * 11 + k * 2.1) * (0.4 + morph.energy) : 0;
    OUT[k * 2] = A.x + nx * (t + flick);
    OUT[k * 2 + 1] = A.y + ny * (t + flick);
    IN[k * 2] = HAIRLINE_IN[k * 2] + (k === 0 ? 0.02 * sp.fringe : 0);
    IN[k * 2 + 1] = HAIRLINE_IN[k * 2 + 1] + (k < 3 ? sp.fringe * (0.3 - k * 0.1) : 0);
  }
  ctx.save();
  ctx.translate(rig.hx, rig.hy);
  ctx.rotate(rig.ha);
  ctx.beginPath();
  spline(ctx, OUT, CAP_N);
  for (let k = CAP_N - 1; k >= 0; k--) ctx.lineTo(IN[k * 2], IN[k * 2 + 1]);
  ctx.closePath();
  const base = ctx.createLinearGradient(0.35, -0.45, -0.4, 0.2);
  base.addColorStop(0, hood ? hsla(pal.c.mid, 0.5, 10) : hsla(pal.hairHsl, 0.92, -44));
  base.addColorStop(1, hood ? hsla(pal.c.tip, 0.35) : hsla(pal.hairHsl, 0.9, -52));
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = d.alpha;
  ctx.fillStyle = base;
  ctx.fill();
  ctx.globalCompositeOperation = 'lighter';
  const sheen = ctx.createLinearGradient(0.35, -0.5, -0.45, 0.25);
  sheen.addColorStop(0, paint.flame ? hsla(pal.c.core, 0.55) : hsla(pal.c.hairTip, 0.32));
  sheen.addColorStop(1, hsla(pal.hairHsl, 0.06));
  ctx.fillStyle = sheen;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.beginPath();
  const lines = hood ? 7 : 9;
  for (let j = 0; j < lines; j++) {
    const v = (j + 0.5) / lines;
    for (let k = 0; k < CAP_N; k++) {
      const w = 0.006 * Math.sin(k * 1.7 + j * 2.3 + morph.flow * 0.8);
      MID[k * 2] = IN[k * 2] + (OUT[k * 2] - IN[k * 2]) * v + w;
      MID[k * 2 + 1] = IN[k * 2 + 1] + (OUT[k * 2 + 1] - IN[k * 2 + 1]) * v + w;
    }
    spline(ctx, MID, CAP_N);
  }
  ctx.strokeStyle = paint.flame ? hsla(pal.c.core, 0.9) : pal.hair;
  ctx.lineWidth = d.px * 0.8;
  ctx.globalAlpha = d.alpha * 0.4;
  ctx.stroke();
  ctx.restore();
  ctx.beginPath();
  spline(ctx, OUT, CAP_N);
  ctx.strokeStyle = paint.flame ? hsla(pal.c.core, 1) : pal.hairTip;
  ctx.lineWidth = d.px * 1.3;
  ctx.globalAlpha = d.alpha * 0.85;
  ctx.stroke();
  ctx.lineWidth = d.px * 4;
  ctx.globalAlpha = d.alpha * 0.12;
  ctx.stroke();
  ctx.restore();
  ctx.globalCompositeOperation = 'source-over';
}

/** Long styles cover the ear. */
export function hidesEar(style: HairStyle): boolean {
  return style === 'flow' || style === 'wind' || style === 'float' || style === 'hood';
}
