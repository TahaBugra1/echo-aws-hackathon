import { mulberry32 } from '../entity/random';
import type { ArchetypeId, Morphology } from '../types';
import { drawSprite, hsla, sprite, type Palette } from './palette';
import { buildTree, drawTree, spline, splinePoint, type Detail, type Tree } from './primitives';
import type { FigureStyle } from './style';

/**
 * The luminous humanoid: a profile head on a three-quarter bust that dissolves
 * into light below the chest. Figure units: the chest core is the origin, the
 * head is about one unit tall and +x is the direction the face looks.
 */
export const HEAD_N = 23;
export const HAIRLINE = 14;
export const CROWN = 16;
export const NAPE = 21;
export const BODY_N = 16;

// Open head contour: throat, jaw, chin, lips, nose, brow, forehead, crown, back of the skull, nape, neck (head-local units).
const FEMININE = Float32Array.of(
  0.16, 0.56, 0.25, 0.445, 0.355, 0.418, 0.42, 0.352, 0.4, 0.292, 0.442, 0.25, 0.422, 0.218, 0.452, 0.188,
  0.438, 0.14, 0.512, 0.085, 0.452, -0.025, 0.408, -0.088, 0.42, -0.142, 0.408, -0.27, 0.335, -0.418,
  0.17, -0.528, -0.04, -0.566, -0.272, -0.49, -0.43, -0.3, -0.468, -0.075, -0.405, 0.12, -0.285, 0.29, -0.235, 0.5);
const MASCULINE = Float32Array.of(
  0.2, 0.58, 0.285, 0.465, 0.39, 0.442, 0.452, 0.362, 0.425, 0.298, 0.458, 0.256, 0.434, 0.224, 0.462, 0.192,
  0.452, 0.142, 0.548, 0.082, 0.47, -0.035, 0.426, -0.092, 0.462, -0.152, 0.432, -0.285, 0.338, -0.438,
  0.16, -0.55, -0.06, -0.578, -0.3, -0.5, -0.458, -0.3, -0.49, -0.07, -0.425, 0.128, -0.3, 0.3, -0.27, 0.52);

export interface Rig {
  m: number;                 // masculinity 0…1
  sh: number;                // near shoulder half-width (−x side)
  shFar: number;             // far shoulder half-width (+x side, the side the face turns to)
  nw: number;                // neck half-width
  hx: number; hy: number;    // head pivot in figure space
  ha: number; c: number; s: number;
  local: Float32Array;       // head contour, head-local
  fig: Float32Array;         // head contour, figure space
  body: Float32Array;        // torso contour, figure space
  eyeX: number; eyeY: number;
}

export function createRig(): Rig {
  return {
    m: 0.5, sh: 0.9, shFar: 0.81, nw: 0.15, hx: 0.04, hy: -1.58, ha: 0, c: 1, s: 0,
    local: new Float32Array(HEAD_N * 2), fig: new Float32Array(HEAD_N * 2), body: new Float32Array(BODY_N * 2),
    eyeX: 0.34, eyeY: -0.06,
  };
}

export const headX = (rig: Rig, x: number, y: number): number => rig.hx + x * rig.c - y * rig.s;
export const headY = (rig: Rig, x: number, y: number): number => rig.hy + x * rig.s + y * rig.c;

function put(a: Float32Array, i: number, x: number, y: number): void { a[i * 2] = x; a[i * 2 + 1] = y; }

/** Poses the figure for this frame. Bass widens the shoulders, transients lift the head, centroid turns it. */
export function poseRig(rig: Rig, masculinity: number, tilt: number, morph: Morphology, time: number, motion: number): void {
  const m = masculinity;
  rig.m = m;
  for (let i = 0; i < HEAD_N * 2; i++) rig.local[i] = FEMININE[i] + (MASCULINE[i] - FEMININE[i]) * m;
  const breathe = Math.sin(time * 1.1) * motion;
  rig.ha = tilt + Math.sin(time * 0.43) * 0.03 * motion + morph.sway * 0.07 - morph.pulse * 0.07;
  rig.hx = 0.04 + Math.sin(time * 0.37) * 0.012 * motion;
  rig.hy = -1.58 - morph.pulse * 0.035 + breathe * 0.006;
  rig.c = Math.cos(rig.ha);
  rig.s = Math.sin(rig.ha);
  for (let i = 0; i < HEAD_N; i++) {
    const x = rig.local[i * 2], y = rig.local[i * 2 + 1];
    put(rig.fig, i, headX(rig, x, y), headY(rig, x, y));
  }
  const grow = 1 + 0.11 * morph.mass + 0.05 * morph.pulse + breathe * 0.008;
  const sh = (0.8 + 0.27 * m) * grow, sf = sh * 0.9, nw = (0.118 + 0.07 * m) * (1 + 0.1 * morph.mass);
  rig.sh = sh; rig.shFar = sf; rig.nw = nw;
  rig.eyeX = 0.338 + 0.012 * m;
  rig.eyeY = -0.058 - 0.006 * m;
  const trap = -0.58 - 0.05 * m, b = rig.body;
  put(b, 0, -sh * 0.9, 1.6);
  put(b, 1, -sh * 0.99, 0.8);
  put(b, 2, -sh * 1.05, 0.05);
  put(b, 3, -sh * (1 + 0.04 * m), -0.29);
  put(b, 4, -sh * 0.84, -0.47 - 0.02 * m);
  put(b, 5, -sh * 0.5, trap);
  put(b, 6, -nw * 1.4, -0.74);
  put(b, 7, rig.fig[44], rig.fig[45]);
  put(b, 8, rig.fig[0], rig.fig[1]);
  put(b, 9, nw * 1.45 + 0.02, -0.75);
  put(b, 10, sf * 0.5, trap + 0.01);
  put(b, 11, sf * 0.84, -0.46 - 0.02 * m);
  put(b, 12, sf * (1 + 0.04 * m), -0.28);
  put(b, 13, sf * 1.04, 0.05);
  put(b, 14, sf * 0.98, 0.8);
  put(b, 15, sf * 0.88, 1.6);
}

export function bodyPath(ctx: CanvasRenderingContext2D, rig: Rig): void {
  ctx.beginPath();
  spline(ctx, rig.body, BODY_N);
  ctx.closePath();
}

/** Body and head outlines in figure space (for echoes and the seed silhouette). */
export function silhouettePath(ctx: CanvasRenderingContext2D, rig: Rig): void {
  ctx.beginPath();
  spline(ctx, rig.body, BODY_N);
  ctx.closePath();
  spline(ctx, rig.fig, HEAD_N);
  ctx.closePath();
}

function verticalFade(ctx: CanvasRenderingContext2D, pal: Palette, top: number, bottom: number): CanvasGradient {
  const g = ctx.createLinearGradient(0, top, 0, bottom);
  g.addColorStop(0, hsla(pal.c.rim, 1, 6));
  g.addColorStop(0.55, hsla(pal.c.rim2, 0.8));
  g.addColorStop(1, hsla(pal.c.rim2, 0));
  return g;
}

/** Dark translucent torso lit from the chest core, with rim light and anatomical light lines. */
export function drawBody(ctx: CanvasRenderingContext2D, rig: Rig, pal: Palette, d: Detail, glow: number): void {
  if (d.alpha < 0.01) return;
  const fill = ctx.createLinearGradient(0, -1.25, 0, 1.55);
  fill.addColorStop(0, pal.skinTop);
  fill.addColorStop(0.42, pal.skinMid);
  fill.addColorStop(0.7, pal.skinLow);
  fill.addColorStop(0.94, pal.skinEnd);
  const rim = verticalFade(ctx, pal, -1.1, 1.25);
  bodyPath(ctx, rig);
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = d.alpha;
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.globalCompositeOperation = 'lighter';
  const light = ctx.createRadialGradient(0, -0.08, 0, 0, -0.08, 1.45);
  light.addColorStop(0, hsla(pal.c.root, 0.5 * (0.3 + 0.7 * glow)));
  light.addColorStop(0.32, hsla(pal.c.mid, 0.2 * (0.3 + 0.7 * glow)));
  light.addColorStop(1, hsla(pal.c.mid, 0));
  ctx.fillStyle = light;
  ctx.fillRect(-2.4, -1.6, 4.8, 3.4);
  ctx.strokeStyle = rim;
  ctx.lineWidth = 0.17;
  ctx.globalAlpha = d.alpha * 0.1;
  ctx.stroke();
  ctx.lineWidth = 0.05;
  ctx.globalAlpha = d.alpha * 0.24;
  ctx.stroke();
  innerLines(ctx, rig, pal, d);
  ctx.restore();
  bodyPath(ctx, rig);
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = rim;
  ctx.lineWidth = d.px * 1.4;
  ctx.globalAlpha = d.alpha * 0.9;
  ctx.stroke();
  ctx.globalCompositeOperation = 'source-over';
}

function innerLines(ctx: CanvasRenderingContext2D, rig: Rig, pal: Palette, d: Detail): void {
  const sh = rig.sh, sf = rig.shFar, m = rig.m, nw = rig.nw;
  const fade = ctx.createLinearGradient(0, -0.8, 0, 1.1);
  fade.addColorStop(0, pal.line);
  fade.addColorStop(1, hsla(pal.c.rim, 0));
  ctx.beginPath();
  ctx.moveTo(-nw * 0.8, -0.63);
  ctx.quadraticCurveTo(-sh * 0.4, -0.53, -sh * 0.76, -0.5);
  ctx.moveTo(nw * 1.2, -0.64);
  ctx.quadraticCurveTo(sf * 0.42, -0.55, sf * 0.76, -0.49);
  ctx.moveTo(-sh * 0.8, -0.2);
  ctx.quadraticCurveTo(-sh * 0.72, 0.4, -sh * 0.75, 1.05);
  ctx.moveTo(sf * 0.8, -0.19);
  ctx.quadraticCurveTo(sf * 0.73, 0.4, sf * 0.76, 1.05);
  const cy = 0.2 + 0.05 * (1 - m), depth = 0.08 + 0.08 * (1 - m);
  ctx.moveTo(-sh * 0.68, cy - 0.16);
  ctx.quadraticCurveTo(-sh * 0.42, cy + depth, -0.07, cy);
  ctx.moveTo(sf * 0.66, cy - 0.16);
  ctx.quadraticCurveTo(sf * 0.4, cy + depth, 0.07, cy);
  ctx.moveTo(0.01, -0.6);
  ctx.lineTo(0, -0.18);
  ctx.strokeStyle = fade;
  ctx.lineWidth = d.px;
  ctx.globalAlpha = d.alpha * 0.3;
  ctx.stroke();
}

/** Profile head with a luminous face edge. Drawn in head-local space. */
export function drawHead(ctx: CanvasRenderingContext2D, rig: Rig, style: FigureStyle, pal: Palette, d: Detail,
  glow: number, showEar: boolean): void {
  if (d.alpha < 0.01) return;
  const L = rig.local;
  ctx.save();
  ctx.translate(rig.hx, rig.hy);
  ctx.rotate(rig.ha);
  ctx.beginPath();
  spline(ctx, L, HEAD_N);
  ctx.closePath();
  const fill = ctx.createLinearGradient(-0.5, -0.2, 0.55, 0.15);
  fill.addColorStop(0, pal.skinMid);
  fill.addColorStop(0.55, pal.skinTop);
  fill.addColorStop(1, hsla(pal.c.skin, 0.97, 9));
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = d.alpha;
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.globalCompositeOperation = 'lighter';
  const light = ctx.createRadialGradient(0.3, 0.02, 0, 0.3, 0.02, 0.62);
  light.addColorStop(0, hsla(pal.c.rim, 0.14 + 0.2 * glow));
  light.addColorStop(1, hsla(pal.c.rim, 0));
  ctx.fillStyle = light;
  ctx.fillRect(-0.6, -0.7, 1.3, 1.4);
  ctx.beginPath();
  spline(ctx, L, HAIRLINE + 1);
  ctx.strokeStyle = pal.rim;
  ctx.lineWidth = 0.11;
  ctx.globalAlpha = d.alpha * (0.08 + 0.08 * glow);
  ctx.stroke();
  ctx.lineWidth = 0.035;
  ctx.globalAlpha = d.alpha * (0.22 + 0.2 * glow);
  ctx.stroke();
  ctx.beginPath();
  spline(ctx, L, HEAD_N - HAIRLINE, true, 1, HAIRLINE);
  ctx.strokeStyle = pal.rimSoft;
  ctx.lineWidth = 0.08;
  ctx.globalAlpha = d.alpha * 0.09;
  ctx.stroke();
  ctx.restore();
  ctx.globalCompositeOperation = 'lighter';
  ctx.beginPath();
  spline(ctx, L, HAIRLINE + 1);
  ctx.strokeStyle = pal.rim;
  ctx.lineWidth = d.px * 1.5;
  ctx.globalAlpha = d.alpha * 0.95;
  ctx.stroke();
  ctx.beginPath();
  spline(ctx, L, HEAD_N - HAIRLINE, true, 1, HAIRLINE);
  ctx.strokeStyle = pal.rimSoft;
  ctx.lineWidth = d.px * 1.1;
  ctx.globalAlpha = d.alpha * 0.55;
  ctx.stroke();
  drawFace(ctx, rig, style, pal, d, glow, showEar);
  ctx.restore();
  ctx.globalCompositeOperation = 'source-over';
}

function drawFace(ctx: CanvasRenderingContext2D, rig: Rig, style: FigureStyle, pal: Palette, d: Detail, glow: number, showEar: boolean): void {
  const L = rig.local, m = rig.m, ex = rig.eyeX, ey = rig.eyeY;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(ex - 0.075, ey - 0.055);
  ctx.quadraticCurveTo(ex - 0.005, ey - 0.098 - 0.012 * m, ex + 0.072, ey - 0.07 - 0.008 * m);
  ctx.moveTo(ex - 0.035, ey + 0.115);
  ctx.quadraticCurveTo(ex - 0.13, ey + 0.13, ex - 0.215, ey + 0.075);
  ctx.moveTo(-0.035, 0.12 + 0.02 * m);
  ctx.quadraticCurveTo(0.1 + 0.04 * m, 0.37 + 0.03 * m, L[4] - 0.02, L[5] - 0.012);
  ctx.moveTo(L[12], L[13]);
  ctx.quadraticCurveTo(L[12] - 0.03, L[13] + 0.006, L[12] - 0.06, L[13] - 0.004);
  ctx.moveTo(L[16] - 0.012, L[17] - 0.008);
  ctx.quadraticCurveTo(L[16] - 0.045, L[17] - 0.03, L[16] - 0.028, L[17] - 0.062);
  ctx.strokeStyle = pal.line;
  ctx.lineWidth = d.px * 1.1;
  ctx.globalAlpha = d.alpha * 0.36;
  ctx.stroke();
  if (showEar) {
    ctx.beginPath();
    ctx.moveTo(-0.02, -0.085);
    ctx.bezierCurveTo(-0.115, -0.105, -0.125, 0.075, -0.035, 0.105);
    ctx.moveTo(-0.045, -0.04);
    ctx.quadraticCurveTo(-0.085, 0, -0.05, 0.05);
    ctx.globalAlpha = d.alpha * 0.3;
    ctx.stroke();
  }
  const eyeGlow = sprite(pal.c.rim);
  if (style.gaze === 'closed') {
    ctx.beginPath();
    ctx.moveTo(ex - 0.05, ey - 0.006);
    ctx.quadraticCurveTo(ex - 0.002, ey + 0.026, ex + 0.05, ey - 0.004);
    for (let k = 0; k < 4; k++) {
      const t = 0.2 + k * 0.2, lx = ex - 0.05 + 0.1 * t, ly = ey - 0.006 + 0.021 * Math.sin(Math.PI * t);
      ctx.moveTo(lx, ly);
      ctx.lineTo(lx - 0.008 - 0.004 * k, ly + 0.02);
    }
    ctx.strokeStyle = pal.rim;
    ctx.lineWidth = d.px * 1.3;
    ctx.globalAlpha = d.alpha * 0.85;
    ctx.stroke();
    drawSprite(ctx, eyeGlow, ex, ey + 0.01, 0.07, d.alpha * 0.25 * (0.5 + glow));
  } else {
    ctx.beginPath();
    ctx.moveTo(ex - 0.048, ey + 0.002);
    ctx.quadraticCurveTo(ex - 0.004, ey - 0.03, ex + 0.046, ey - 0.008);
    ctx.quadraticCurveTo(ex + 0.004, ey + 0.022, ex - 0.048, ey + 0.002);
    ctx.fillStyle = hsla(pal.c.rim, style.gaze === 'glow' ? 0.9 : 0.5, 12);
    ctx.globalAlpha = d.alpha * (0.6 + 0.4 * glow);
    ctx.fill();
    ctx.strokeStyle = pal.rim;
    ctx.lineWidth = d.px;
    ctx.globalAlpha = d.alpha * 0.7;
    ctx.stroke();
    const r = style.gaze === 'glow' ? 0.09 + 0.06 * glow : 0.055;
    drawSprite(ctx, eyeGlow, ex + 0.012, ey - 0.004, r, d.alpha * (0.45 + 0.45 * glow));
  }
}

const SIGIL: Record<ArchetypeId, number> = { kozmik: 4, gelgit: 3, firtina: 5, yanki: 6, kivilcim: 4 };

/** Chest core: the entity's light source. Grows with bass, flashes with transients. */
export function drawCore(ctx: CanvasRenderingContext2D, pal: Palette, archetype: ArchetypeId | null, morph: Morphology,
  d: Detail, time: number, strength: number): void {
  if (strength <= 0.01) return;
  const e = morph.energy, p = morph.pulse;
  const r = 0.07 * (1 + 0.5 * morph.mass + 1.1 * p) * (0.5 + 0.5 * strength);
  ctx.globalCompositeOperation = 'lighter';
  drawSprite(ctx, sprite(pal.halo), 0, 0, r * 11, d.alpha * (0.2 + 0.35 * e + 0.35 * p) * strength);
  drawSprite(ctx, sprite(pal.c.root), 0, 0, r * 5, d.alpha * (0.45 + 0.35 * e) * strength);
  drawSprite(ctx, sprite(pal.core, true), 0, 0, r * 2.6, d.alpha * strength);
  const n = archetype ? SIGIL[archetype] : 4;
  const rot = time * 0.25 - Math.PI / 2, outer = r * (2.8 + 2 * p + 0.8 * e), inner = r * 0.42;
  ctx.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = rot + (i * Math.PI) / n, rr = i % 2 ? inner : outer * (i % 4 === 0 ? 1 : 0.62);
    if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
    else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fillStyle = hsla(pal.c.core, 1);
  ctx.globalAlpha = d.alpha * (0.5 + 0.4 * e) * strength;
  ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
}

const veins: Tree[] = [];
let veinSeed = -1;
const VEIN_ANGLE = [-2.3, -0.85, -1.62, -2.9, -0.25, 2.25, 0.9];

/** Energy veins branching from the core inside the torso. High frequencies grow more branch levels. */
export function drawVeins(ctx: CanvasRenderingContext2D, rig: Rig, seed: number, pal: Palette, d: Detail, grow: number, sway: number): void {
  if (d.alpha < 0.01 || grow <= 0) return;
  if (veinSeed !== seed) {
    veinSeed = seed;
    const random = mulberry32(seed ^ 0x51ed);
    veins.length = 0;
    for (let i = 0; i < VEIN_ANGLE.length; i++) veins.push(buildTree(random, 4, 0.55, 0.25));
  }
  ctx.save();
  bodyPath(ctx, rig);
  ctx.clip();
  const len = 0.25 * (rig.sh / 0.9);
  for (let i = 0; i < veins.length; i++) drawTree(ctx, veins[i], 0, 0, VEIN_ANGLE[i], len * (i === 2 ? 1.3 : 1), grow, pal.vein, pal.spark, d, sway);
  ctx.restore();
}

const point = { x: 0, y: 0 };

function dust(ctx: CanvasRenderingContext2D, pts: Float32Array, count: number, image: HTMLCanvasElement, d: Detail, alpha: number,
  time: number, start: number, per: number, maxY: number): number {
  let k = start;
  for (let i = 0; i < count - 1; i++) {
    for (let j = 0; j < per; j++) {
      splinePoint(pts, count, i, j / per, point);
      k++;
      if (point.y > maxY) continue;
      const twinkle = 0.3 + 0.7 * Math.pow(Math.sin(time * 1.3 + k * 1.618), 2);
      drawSprite(ctx, image, point.x, point.y, d.px * (2.4 + 2.2 * twinkle), alpha * twinkle);
    }
  }
  return k;
}

/** The unborn entity: a constellation of the human outline the voice will fill. */
export function drawGhost(ctx: CanvasRenderingContext2D, rig: Rig, pal: Palette, d: Detail, alpha: number, time: number): void {
  if (alpha < 0.01) return;
  ctx.globalCompositeOperation = 'lighter';
  silhouettePath(ctx, rig);
  const fade = ctx.createLinearGradient(0, -2, 0, 1.2);
  fade.addColorStop(0, hsla(pal.c.rim, 0.9));
  fade.addColorStop(0.7, hsla(pal.c.rim2, 0.5));
  fade.addColorStop(1, hsla(pal.c.rim2, 0));
  ctx.strokeStyle = fade;
  ctx.lineWidth = d.px * 0.8;
  ctx.globalAlpha = alpha * 0.35;
  ctx.stroke();
  const image = sprite(pal.spark);
  const k = dust(ctx, rig.body, BODY_N, image, d, alpha, time, 0, 4, 1.1);
  dust(ctx, rig.fig, HEAD_N, image, d, alpha, time, k, 2, 9);
  ctx.globalCompositeOperation = 'source-over';
}
