import { noise1 } from '../entity/random';
import { drawSprite, sprite, type HSL } from './palette';

/**
 * Procedural drawing primitives. Geometry is written into shared scratch
 * buffers (no per-frame allocation), then filled or stroked.
 */
export const TAU = Math.PI * 2;
const MAX = 72;
export const S = {
  n: 0,
  x: new Float32Array(MAX + 1), y: new Float32Array(MAX + 1),
  nx: new Float32Array(MAX + 1), ny: new Float32Array(MAX + 1),
  l: new Float32Array(MAX + 1), r: new Float32Array(MAX + 1),
  h: new Float32Array(MAX + 1),
};

export const clamp01 = (x: number): number => (x <= 0 ? 0 : x >= 1 ? 1 : x || 0);
export const smooth = (x: number): number => { const t = clamp01(x); return t * t * (3 - 2 * t); };
export const easeOut = (x: number): number => 1 - Math.pow(1 - clamp01(x), 3);

export interface SpineSpec {
  x: number; y: number; angle: number; length: number; bend: number;
  bendPower?: number; wave?: number; waveFreq?: number; phase?: number; gravity?: number; segments: number;
}

/** Integrates a heading along the length, so curvature produces natural organic spines. */
export function traceSpine(p: SpineSpec): void {
  const n = Math.max(2, Math.min(MAX, Math.round(p.segments)));
  const step = p.length / n, bp = p.bendPower ?? 1, wave = p.wave ?? 0, wf = (p.waveFreq ?? 1) * TAU, ph = p.phase ?? 0, g = p.gravity ?? 0;
  let x = p.x, y = p.y;
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    let heading = p.angle + p.bend * Math.pow(u, bp) + wave * u * Math.sin(u * wf - ph);
    if (g) heading += g * u * Math.cos(heading);
    const c = Math.cos(heading), s = Math.sin(heading);
    S.x[i] = x; S.y[i] = y; S.nx[i] = -s; S.ny[i] = c; S.h[i] = heading;
    x += c * step; y += s * step;
  }
  S.n = n;
}

export interface WidthSpec { width: number; skew?: number; round?: number; asym?: number; ripple?: number; rippleFreq?: number; phase?: number; jag?: number; root?: number }

/** Membrane half-widths: a petal profile with asymmetric, rippling edges. */
export function shapeMembrane(w: WidthSpec): void {
  const n = S.n;
  const skew = Math.min(0.88, Math.max(0.12, w.skew ?? 0.42));
  const a = Math.log(0.5) / Math.log(skew), round = w.round ?? 0.8, asym = w.asym ?? 0;
  const rip = w.ripple ?? 0, rf = (w.rippleFreq ?? 3) * TAU, ph = w.phase ?? 0, jag = w.jag ?? 0, root = w.root ?? 0;
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const body = Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(u, a))), round);
    const base = w.width * Math.max(root * (1 - u), body);
    const j = jag ? (Math.abs(Math.sin(u * rf * 1.7 + ph * 1.3)) * 2 - 1) * jag : 0;
    S.l[i] = base * (1 + asym) * Math.max(0.04, 1 + rip * Math.sin(u * rf + ph) + j);
    S.r[i] = base * (1 - asym) * Math.max(0.04, 1 + rip * Math.sin(u * rf * 1.31 + ph * 1.17 + 2.1) - j * 0.7);
  }
}

/** Tendril half-widths: tapering ribbon with optional ruffles. */
export function shapeTaper(width: number, power = 0.85, ruffle = 0, ruffleFreq = 0, phase = 0): void {
  const n = S.n;
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const w = width * Math.pow(1 - u, power) * (ruffle ? 1 + ruffle * Math.sin(u * ruffleFreq * TAU - phase) : 1);
    S.l[i] = S.r[i] = Math.max(0, w);
  }
}

const px = (i: number, v: number): number => S.x[i] + S.nx[i] * (v >= 0 ? S.l[i] : S.r[i]) * v;
const py = (i: number, v: number): number => S.y[i] + S.ny[i] * (v >= 0 ? S.l[i] : S.r[i]) * v;

/** Smooth curve along lateral position v (−1 … 1) between samples `from` and `to`. */
export function strand(ctx: CanvasRenderingContext2D, v: number, from = 0, to = S.n, move = true): void {
  if (to - from < 1) return;
  if (move) ctx.moveTo(px(from, v), py(from, v)); else ctx.lineTo(px(from, v), py(from, v));
  for (let i = from + 1; i < to; i++) {
    const bx = px(i, v), by = py(i, v);
    ctx.quadraticCurveTo(bx, by, (bx + px(i + 1, v)) / 2, (by + py(i + 1, v)) / 2);
  }
  ctx.lineTo(px(to, v), py(to, v));
}

function strandBack(ctx: CanvasRenderingContext2D, v: number, from = 0, to = S.n): void {
  ctx.lineTo(px(to, v), py(to, v));
  for (let i = to - 1; i > from; i--) {
    const bx = px(i, v), by = py(i, v);
    ctx.quadraticCurveTo(bx, by, (bx + px(i - 1, v)) / 2, (by + py(i - 1, v)) / 2);
  }
  ctx.lineTo(px(from, v), py(from, v));
}

export function outline(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath();
  strand(ctx, 1);
  strandBack(ctx, -1);
  ctx.closePath();
}

function band(ctx: CanvasRenderingContext2D, v0: number, v1: number, from: number, to: number): void {
  strand(ctx, v0, from, to);
  strandBack(ctx, v1, from, to);
  ctx.closePath();
}

export interface Ink { body0: string; body1: string; body2: string; fold: string; vein: string; rim: string; glow: string; tip: HSL | null }
export interface Detail { alpha: number; px: number; veins: number; branching: number; shimmer: number; glow: number; quality: number; time: number; phase: number }

export function detail(): Detail {
  return { alpha: 1, px: 1, veins: 3, branching: 0, shimmer: 0, glow: 0.5, quality: 2, time: 0, phase: 0 };
}

/** Translucent membrane: gradient body, folds, veins, branching veins, luminous rim and edge cilia. */
export function drawMembrane(ctx: CanvasRenderingContext2D, ink: Ink, d: Detail, additive = false): void {
  if (d.alpha < 0.01) return;
  const n = S.n;
  const g = ctx.createLinearGradient(S.x[0], S.y[0], S.x[n], S.y[n]);
  g.addColorStop(0, ink.body0); g.addColorStop(0.42, ink.body1); g.addColorStop(1, ink.body2);
  ctx.globalCompositeOperation = additive ? 'lighter' : 'source-over';
  ctx.globalAlpha = d.alpha;
  ctx.fillStyle = g;
  outline(ctx);
  ctx.fill();
  if (d.quality > 0 && !additive) {
    ctx.globalAlpha = d.alpha * 0.5;
    ctx.fillStyle = ink.fold;
    ctx.beginPath();
    band(ctx, 0.42, 0.8, 1, n - 1);
    band(ctx, -0.5, -0.86, 1, n - 1);
    ctx.fill();
  }
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = ink.vein;
  if (d.veins > 0) {
    ctx.lineWidth = d.px * 0.7;
    ctx.globalAlpha = d.alpha * 0.26;
    ctx.beginPath();
    for (let k = 1; k <= d.veins; k++) strand(ctx, ((k / (d.veins + 1)) * 2 - 1) * 0.9, 0, n - 1);
    ctx.stroke();
  }
  ctx.lineWidth = d.px * 1.5;
  ctx.globalAlpha = d.alpha * 0.48;
  ctx.beginPath();
  strand(ctx, 0, 0, Math.round(n * 0.86));
  ctx.stroke();
  if (d.branching > 0.02) branchVeins(ctx, d, ink);
  ctx.beginPath();
  strand(ctx, 1);
  strand(ctx, -1);
  ctx.strokeStyle = ink.glow;
  ctx.lineWidth = d.px * (3.5 + 3 * d.glow);
  ctx.globalAlpha = d.alpha * (0.08 + 0.12 * d.glow);
  ctx.stroke();
  ctx.strokeStyle = ink.rim;
  ctx.lineWidth = d.px * (0.9 + 0.6 * d.glow);
  ctx.globalAlpha = d.alpha * (0.5 + 0.45 * d.glow);
  ctx.stroke();
  if (d.shimmer > 0.05 && d.quality > 0) cilia(ctx, d, ink);
  if (ink.tip && d.glow > 0.05) drawSprite(ctx, sprite(ink.tip), S.x[n], S.y[n], d.px * (8 + 16 * d.glow), d.alpha * 0.5 * d.glow);
  ctx.globalCompositeOperation = 'source-over';
}

function branchVeins(ctx: CanvasRenderingContext2D, d: Detail, ink: Ink): void {
  const n = S.n, count = 3 + Math.round(d.branching * 6), reach = 0.35 + 0.6 * d.branching;
  ctx.beginPath();
  for (let k = 0; k < count; k++) {
    const i = Math.max(1, Math.min(n - 3, Math.round(n * (0.18 + (0.68 * (k + 0.5)) / count))));
    const side = k % 2 ? 1 : -1;
    const j = i + 2;
    ctx.moveTo(px(i, 0), py(i, 0));
    ctx.quadraticCurveTo(px(i + 1, side * reach * 0.4), py(i + 1, side * reach * 0.4), px(j, side * reach), py(j, side * reach));
    if (d.branching > 0.4) {
      ctx.moveTo(px(i + 1, side * reach * 0.55), py(i + 1, side * reach * 0.55));
      ctx.lineTo(px(j + 1, side * Math.min(0.98, reach * 1.2)), py(j + 1, side * Math.min(0.98, reach * 1.2)));
    }
  }
  ctx.strokeStyle = ink.vein;
  ctx.lineWidth = d.px * 0.65;
  ctx.globalAlpha = d.alpha * (0.16 + 0.4 * d.branching);
  ctx.stroke();
}

function cilia(ctx: CanvasRenderingContext2D, d: Detail, ink: Ink): void {
  const n = S.n, len = d.px * (2 + 10 * d.shimmer);
  ctx.beginPath();
  for (let i = 2; i < n - 1; i += 2) {
    const flick = Math.sin(d.time * 9 + i * 1.7 + d.phase) * 0.6;
    for (let side = -1; side <= 1; side += 2) {
      const x0 = px(i, side), y0 = py(i, side);
      const ox = S.nx[i] * side + S.ny[i] * flick * 0.4, oy = S.ny[i] * side - S.nx[i] * flick * 0.4;
      ctx.moveTo(x0, y0);
      ctx.lineTo(x0 + ox * len, y0 + oy * len);
    }
  }
  ctx.strokeStyle = ink.rim;
  ctx.lineWidth = d.px * 0.55;
  ctx.globalAlpha = d.alpha * 0.4 * d.shimmer;
  ctx.stroke();
}

export interface TendrilInk { body: string; fade: string; line: string; glow: string; tip: HSL | null }

/** Glowing ribbon or filament along the current spine; optional side branches. */
export function drawTendril(ctx: CanvasRenderingContext2D, ink: TendrilInk, d: Detail, width: number): void {
  if (d.alpha < 0.01) return;
  const n = S.n;
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createLinearGradient(S.x[0], S.y[0], S.x[n], S.y[n]);
  g.addColorStop(0, ink.body); g.addColorStop(1, ink.fade);
  if (width > d.px * 1.6) {
    ctx.fillStyle = g;
    ctx.globalAlpha = d.alpha * 0.55;
    outline(ctx);
    ctx.fill();
  }
  ctx.beginPath();
  strand(ctx, 0);
  ctx.strokeStyle = ink.glow;
  ctx.lineWidth = d.px * (3 + 3 * d.glow);
  ctx.globalAlpha = d.alpha * 0.08 * (1 + d.glow);
  ctx.stroke();
  const line = ctx.createLinearGradient(S.x[0], S.y[0], S.x[n], S.y[n]);
  line.addColorStop(0, ink.line); line.addColorStop(0.7, ink.line); line.addColorStop(1, ink.fade);
  ctx.strokeStyle = line;
  ctx.lineWidth = d.px * (0.8 + 0.5 * d.glow);
  ctx.globalAlpha = d.alpha * 0.7;
  ctx.stroke();
  if (d.branching > 0.04) {
    ctx.beginPath();
    const count = Math.round(2 + d.branching * 6);
    for (let k = 0; k < count; k++) {
      const i = Math.min(n - 2, Math.round(n * (0.3 + (0.6 * k) / count)));
      const side = k % 2 ? 1 : -1;
      const a = S.h[i] + side * (0.6 + 0.3 * Math.sin(d.time * 2 + k + d.phase));
      const len = (6 + 18 * d.branching) * (1 - i / n) * d.px * 2.2;
      const x0 = S.x[i], y0 = S.y[i];
      ctx.moveTo(x0, y0);
      ctx.quadraticCurveTo(x0 + Math.cos(a) * len * 0.5, y0 + Math.sin(a) * len * 0.5, x0 + Math.cos(a + side * 0.4) * len, y0 + Math.sin(a + side * 0.4) * len);
    }
    ctx.strokeStyle = ink.line;
    ctx.lineWidth = d.px * 0.6;
    ctx.globalAlpha = d.alpha * 0.45 * d.branching;
    ctx.stroke();
  }
  if (ink.tip && d.glow > 0.1) drawSprite(ctx, sprite(ink.tip), S.x[n], S.y[n], d.px * 6 * (0.5 + d.glow), d.alpha * 0.35 * d.glow);
  ctx.globalCompositeOperation = 'source-over';
}

export interface Tree { count: number; parent: Int16Array; angle: Float32Array; len: Float32Array; level: Uint8Array; phase: Float32Array; leaf: Uint8Array; maxLevel: number }

export function buildTree(random: () => number, levels = 4, spread = 0.6, fork = 0.3): Tree {
  const parent = [-1], angle = [0], len = [1], level = [0], phase = [random() * TAU];
  for (let i = 0; i < parent.length && parent.length < 60; i++) {
    if (level[i] >= levels) continue;
    const kids = random() < fork ? 3 : 2;
    for (let k = 0; k < kids && parent.length < 60; k++) {
      const side = kids === 2 ? (k ? 1 : -1) : k - 1;
      parent.push(i);
      angle.push(side * spread * (0.55 + 0.6 * random()) + (random() - 0.5) * 0.25);
      len.push(0.55 + 0.3 * random());
      level.push(level[i] + 1);
      phase.push(random() * TAU);
    }
  }
  const count = parent.length;
  const leaf = new Uint8Array(count).fill(1);
  for (let k = 1; k < count; k++) leaf[parent[k]] = 0;
  return { count, parent: Int16Array.from(parent), angle: Float32Array.from(angle), len: Float32Array.from(len),
    level: Uint8Array.from(level), phase: Float32Array.from(phase), leaf, maxLevel: levels };
}

const tx = new Float32Array(64), ty = new Float32Array(64), ta = new Float32Array(64), tl = new Float32Array(64);

/** Branching filaments. `grow` is the number of visible levels (fractional values grow smoothly). */
export function drawTree(ctx: CanvasRenderingContext2D, tree: Tree, x: number, y: number, angle: number, length: number,
  grow: number, line: string, tip: HSL, d: Detail, sway = 0): void {
  if (grow <= 0 || d.alpha < 0.01) return;
  for (let k = 0; k < tree.count; k++) {
    const p = tree.parent[k], level = tree.level[k];
    const visible = clamp01(grow - level);
    const a = (p < 0 ? angle : ta[p]) + tree.angle[k] + Math.sin(d.time * 1.4 + tree.phase[k]) * 0.07 * (level + 1) + sway * 0.08 * level;
    const full = (p < 0 ? length : tl[p]) * tree.len[k];
    ta[k] = a; tl[k] = full;
    const bx = p < 0 ? x : tx[p], by = p < 0 ? y : ty[p];
    tx[k] = bx + Math.cos(a) * full * visible;
    ty[k] = by + Math.sin(a) * full * visible;
  }
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = line;
  for (let level = 0; level <= tree.maxLevel && level < grow; level++) {
    ctx.beginPath();
    for (let k = 0; k < tree.count; k++) {
      if (tree.level[k] !== level) continue;
      const p = tree.parent[k];
      const bx = p < 0 ? x : tx[p], by = p < 0 ? y : ty[p];
      const bend = (tree.phase[k] - Math.PI) * 0.05 * tl[k];
      ctx.moveTo(bx, by);
      ctx.quadraticCurveTo((bx + tx[k]) / 2 - Math.sin(ta[k]) * bend, (by + ty[k]) / 2 + Math.cos(ta[k]) * bend, tx[k], ty[k]);
    }
    ctx.lineWidth = d.px * Math.max(0.45, 1.3 - level * 0.26);
    ctx.globalAlpha = d.alpha * Math.max(0.2, 0.75 - level * 0.13);
    ctx.stroke();
  }
  const glow = sprite(tip);
  for (let k = 0; k < tree.count; k++) {
    if (!tree.leaf[k] || grow - tree.level[k] < 0.6) continue;
    drawSprite(ctx, glow, tx[k], ty[k], d.px * (3 + 3 * d.shimmer), d.alpha * (0.45 + 0.4 * Math.sin(d.time * 3 + tree.phase[k]) ** 2));
  }
  ctx.globalCompositeOperation = 'source-over';
}

/** Rising energy plume: noisy strokes whose wiggle travels upward with the motion phase. */
export function drawPlume(ctx: CanvasRenderingContext2D, x: number, y: number, angle: number, spread: number, count: number,
  length: number, width: number, line: string, fade: string, d: Detail, seed: number, flow: number, energy: number): void {
  if (d.alpha < 0.01 || length <= 1) return;
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < count; i++) {
    const t = count > 1 ? i / (count - 1) : 0.5;
    let a = angle + (t - 0.5) * spread + (noise1(i * 3.1 + seed) - 0.5) * 0.35;
    const reach = length * (0.55 + 0.45 * noise1(i * 7.7 + seed + 3));
    let cx = x + (t - 0.5) * width, cy = y;
    const g = ctx.createLinearGradient(cx, cy, cx + Math.cos(a) * reach, cy + Math.sin(a) * reach);
    g.addColorStop(0, line); g.addColorStop(1, fade);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    const steps = 14, ds = reach / steps;
    for (let k = 1; k <= steps; k++) {
      const u = k / steps;
      a += (noise1(i * 13.7 + u * 2.6 - flow * 0.9, seed) - 0.5) * 0.55 * u;
      cx += Math.cos(a) * ds;
      cy += Math.sin(a) * ds;
      ctx.lineTo(cx, cy);
    }
    ctx.strokeStyle = g;
    ctx.lineWidth = d.px * (i % 3 === 0 ? 1.3 : 0.7);
    ctx.globalAlpha = d.alpha * (0.3 + 0.45 * energy);
    ctx.stroke();
  }
  ctx.globalCompositeOperation = 'source-over';
}

/** Catmull-Rom spline through points (flat x,y array) from index `first`, emitted as cubic Béziers. */
export function spline(ctx: CanvasRenderingContext2D, pts: ArrayLike<number>, count: number, move = true, tension = 1, first = 0): void {
  if (count < 2) return;
  const last = first + count - 1;
  if (move) ctx.moveTo(pts[first * 2], pts[first * 2 + 1]); else ctx.lineTo(pts[first * 2], pts[first * 2 + 1]);
  const k = tension / 6;
  for (let i = first; i < last; i++) {
    const i0 = Math.max(first, i - 1) * 2, i1 = i * 2, i2 = (i + 1) * 2, i3 = Math.min(last, i + 2) * 2;
    ctx.bezierCurveTo(
      pts[i1] + (pts[i2] - pts[i0]) * k, pts[i1 + 1] + (pts[i2 + 1] - pts[i0 + 1]) * k,
      pts[i2] - (pts[i3] - pts[i1]) * k, pts[i2 + 1] - (pts[i3 + 1] - pts[i1 + 1]) * k,
      pts[i2], pts[i2 + 1]);
  }
}

/** Point on the same Catmull-Rom curve: segment i (from `first`), parameter t in [0, 1]. */
export function splinePoint(pts: ArrayLike<number>, count: number, i: number, t: number, out: { x: number; y: number }, first = 0): void {
  const last = first + count - 1, j = first + i;
  const i0 = Math.max(first, j - 1) * 2, i1 = j * 2, i2 = Math.min(last, j + 1) * 2, i3 = Math.min(last, j + 2) * 2;
  const t2 = t * t, t3 = t2 * t;
  const a = -0.5 * t3 + t2 - 0.5 * t, b = 1.5 * t3 - 2.5 * t2 + 1, c = -1.5 * t3 + 2 * t2 + 0.5 * t, d = 0.5 * t3 - 0.5 * t2;
  out.x = pts[i0] * a + pts[i1] * b + pts[i2] * c + pts[i3] * d;
  out.y = pts[i0 + 1] * a + pts[i1 + 1] * b + pts[i2 + 1] * c + pts[i3 + 1] * d;
}

export interface FlowSpec {
  x: number; y: number; angle: number; length: number; segments: number;
  target: number; pull: number; curl: number; wave: number; waveFreq: number; phase: number;
}

const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** Strand whose heading is pulled toward a target direction (gravity, wind, buoyancy) while curling and waving. */
export function traceFlow(p: FlowSpec): void {
  const n = Math.max(2, Math.min(MAX, Math.round(p.segments)));
  const step = p.length / n, wf = p.waveFreq * TAU;
  let x = p.x, y = p.y, h = p.angle, prevWave = 0;
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const wave = p.wave * Math.sin(u * wf - p.phase) * u;
    h += wave - prevWave;
    prevWave = wave;
    const c = Math.cos(h), s = Math.sin(h);
    S.x[i] = x; S.y[i] = y; S.nx[i] = -s; S.ny[i] = c; S.h[i] = h;
    x += c * step; y += s * step;
    h += (wrap(p.target - h) * p.pull + p.curl) * step;
  }
  S.n = n;
}
