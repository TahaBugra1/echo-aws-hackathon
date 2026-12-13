import { hash01, mulberry32 } from '../entity/random';
import type { EntityIdentity, Morphology } from '../types';
import { headX, headY, silhouettePath, type Rig } from './figure';
import { drawSprite, hsla, sprite, type Palette } from './palette';
import {
  buildTree, drawMembrane, drawTendril, drawTree, S, shapeMembrane, shapeTaper, TAU, traceFlow, traceSpine,
  type Detail, type FlowSpec, type Ink, type SpineSpec, type TendrilInk, type Tree, type WidthSpec,
} from './primitives';
import type { FigureStyle } from './style';

/**
 * Archetype structures. Each archetype builds a different body plan around the
 * same figure, and each evolution level adds structure rather than brightness:
 * lv1 more motion and extensions, lv2 new layers, lv3 a large advanced form.
 */
export interface Growth { lv1: number; lv2: number; lv3: number; unfold: number }

export interface Attach {
  ctx: CanvasRenderingContext2D;
  rig: Rig;
  pal: Palette;
  morph: Morphology;
  identity: EntityIdentity;
  style: FigureStyle;
  d: Detail;
  time: number;
  g: Growth;
  quality: number;
}

interface Inks { front: Ink; back: Ink; tendril: TendrilInk; flame: TendrilInk; flameInk: Ink }
const inkCache = new WeakMap<Palette, Inks>();

function inks(pal: Palette): Inks {
  let ink = inkCache.get(pal);
  if (!ink) {
    ink = {
      front: { body0: pal.body0, body1: pal.body1, body2: pal.body2, fold: pal.fold, vein: pal.vein, rim: pal.rim, glow: pal.rimSoft, tip: pal.spark },
      back: { body0: pal.back0, body1: pal.back1, body2: hsla(pal.c.tip, 0), fold: pal.fold, vein: pal.vein, rim: pal.rimSoft, glow: pal.rimSoft, tip: null },
      tendril: { body: pal.tendril, fade: pal.tendrilTip, line: pal.line, glow: pal.rimSoft, tip: pal.spark },
      flame: { body: hsla(pal.c.core, 0.75), fade: hsla(pal.c.tip, 0), line: hsla(pal.c.halo, 1, 12), glow: hsla(pal.c.halo, 1), tip: pal.c.core },
      flameInk: { body0: hsla(pal.c.core, 0.9), body1: hsla(pal.c.halo, 0.55), body2: hsla(pal.c.tip, 0.1), fold: pal.fold,
        vein: hsla(pal.c.core, 1), rim: hsla(pal.c.halo, 1, 14), glow: hsla(pal.c.mid, 1), tip: pal.c.core },
    };
    inkCache.set(pal, ink);
  }
  return ink;
}

const SP: SpineSpec = { x: 0, y: 0, angle: 0, length: 1, bend: 0, bendPower: 1.25, wave: 0, waveFreq: 1.1, phase: 0, gravity: 0, segments: 24 };
const WS: WidthSpec = { width: 0.2, skew: 0.42, round: 0.8, asym: 0, ripple: 0, rippleFreq: 3.2, phase: 0, jag: 0, root: 0.15 };
const FS: FlowSpec = { x: 0, y: 0, angle: 0, length: 1, segments: 24, target: 0, pull: 0, curl: 0, wave: 0, waveFreq: 1, phase: 0 };
const tip = { x: 0, y: 0, h: 0 };

function keepTip(): void { tip.x = S.x[S.n]; tip.y = S.y[S.n]; tip.h = S.h[S.n]; }

function paintMembrane(a: Attach, ink: Ink, alpha: number, phase: number, additive: boolean): void {
  const d = a.d, keep = d.alpha, keepPhase = d.phase;
  d.alpha = keep * alpha;
  d.phase = phase;
  drawMembrane(a.ctx, ink, d, additive);
  d.alpha = keep;
  d.phase = keepPhase;
}

/** Petal or wing membrane along a curved spine. */
function membrane(a: Attach, ink: Ink, x: number, y: number, angle: number, length: number, width: number, bend: number,
  phase: number, ripple: number, alpha = 1, skew = 0.42, jag = 0, asym = 0, additive = false): void {
  if (length < 0.03 || alpha < 0.01) return;
  SP.x = x; SP.y = y; SP.angle = angle; SP.length = length; SP.bend = bend; SP.bendPower = 1.25;
  SP.wave = 0.08 + 0.26 * a.morph.deform; SP.waveFreq = 1.1; SP.phase = phase; SP.gravity = 0;
  SP.segments = a.quality > 1 ? 26 : 16;
  traceSpine(SP);
  WS.width = width; WS.skew = skew; WS.round = 0.8; WS.asym = asym; WS.ripple = ripple; WS.rippleFreq = 3.2;
  WS.phase = phase * 1.3; WS.jag = jag; WS.root = 0.15;
  shapeMembrane(WS);
  keepTip();
  paintMembrane(a, ink, alpha, phase, additive);
}

/** Membrane that follows a flowing strand (water ribbons, flame tongues). */
function flowMembrane(a: Attach, ink: Ink, x: number, y: number, angle: number, length: number, width: number,
  target: number, pull: number, curl: number, wave: number, freq: number, phase: number, ripple: number, alpha = 1, jag = 0, skew = 0.3): void {
  if (length < 0.03 || alpha < 0.01) return;
  FS.x = x; FS.y = y; FS.angle = angle; FS.length = length; FS.segments = a.quality > 1 ? 28 : 16;
  FS.target = target; FS.pull = pull; FS.curl = curl; FS.wave = wave; FS.waveFreq = freq; FS.phase = phase;
  traceFlow(FS);
  WS.width = width; WS.skew = skew; WS.round = 0.7; WS.asym = 0; WS.ripple = ripple; WS.rippleFreq = 4;
  WS.phase = phase; WS.jag = jag; WS.root = 0.2;
  shapeMembrane(WS);
  keepTip();
  paintMembrane(a, ink, alpha, phase, true);
}

/** Glowing filament. */
function ribbon(a: Attach, ink: TendrilInk, x: number, y: number, angle: number, length: number, width: number,
  target: number, pull: number, curl: number, wave: number, freq: number, phase: number, alpha = 1, ruffle = 0): void {
  if (length < 0.03 || alpha < 0.01) return;
  FS.x = x; FS.y = y; FS.angle = angle; FS.length = length; FS.segments = a.quality > 1 ? 28 : 16;
  FS.target = target; FS.pull = pull; FS.curl = curl; FS.wave = wave; FS.waveFreq = freq; FS.phase = phase;
  traceFlow(FS);
  shapeTaper(width, 0.9, ruffle, 5, phase * 1.7);
  keepTip();
  const d = a.d, keep = d.alpha;
  d.alpha = keep * alpha;
  drawTendril(a.ctx, ink, d, width);
  d.alpha = keep;
}

const trees: Tree[] = [];
let treeSeed = -1;
function tree(seed: number, i: number): Tree {
  if (treeSeed !== seed) {
    treeSeed = seed;
    const random = mulberry32(seed ^ 0x7ee5);
    trees.length = 0;
    for (let k = 0; k < 10; k++) trees.push(buildTree(random, 4, 0.62, 0.3));
  }
  return trees[i % trees.length];
}

/** Fine branching filaments at a structure tip: the high band grows more levels. */
function filaments(a: Attach, i: number, length: number): void {
  const grow = (0.4 + 3.2 * a.morph.branching) * a.g.unfold;
  if (grow < 0.05) return;
  drawTree(a.ctx, tree(a.identity.seed, i), tip.x, tip.y, tip.h, length, grow, a.pal.line, a.pal.spark, a.d, a.morph.sway);
}

const motion = (a: Attach) => {
  const m = a.morph;
  return {
    open: 0.85 + 0.45 * m.spread + 0.18 * m.pulse,
    reach: (0.72 + 0.55 * m.reach + 0.18 * m.pulse) * a.g.unfold,
    wide: 1 + 0.42 * m.mass,
    asym: a.identity.structure.asymmetry,
  };
};
const bx = (a: Attach, i: number): number => a.rig.body[i * 2];
const by = (a: Attach, i: number): number => a.rig.body[i * 2 + 1];

// ─── KOZMİK: layered petal mantle, long asymmetric tendrils, star filaments; wings at the advanced stage ───

function kozmikBack(a: Attach): void {
  const { rig, morph: m, g } = a, ink = inks(a.pal), k = motion(a);
  if (g.lv3 > 0.01) {
    for (let side = -1; side <= 1; side += 2) {
      const span = side < 0 ? 1 : 0.86;
      for (let j = 3; j >= 0; j--) {
        const angle = side < 0 ? -2.2 - j * 0.24 * k.open : -0.95 + j * 0.24 * k.open;
        const len = (2.15 - j * 0.22) * k.reach * span * (0.3 + 0.7 * g.lv3);
        membrane(a, j === 0 ? ink.front : ink.back, side * 0.22, -0.52, angle, len, (0.36 - j * 0.03) * k.wide,
          -side * (0.25 + 0.55 * m.curl) + m.sway * 0.3, m.flow * 0.5 + j * 1.3 + (side > 0 ? 2 : 0), 0.06 + 0.2 * m.deform,
          0.75 * g.lv3, 0.32, 0, side * 0.25);
        if (j === 0) filaments(a, 6 + (side > 0 ? 1 : 0), 0.22);
      }
    }
  }
  const tendrils = 2 + Math.round(2 * g.lv1);
  for (let i = 0; i < tendrils; i++) {
    const side = i % 2 ? 1 : -1, extra = i >= 2 ? g.lv1 : 1;
    const x = side < 0 ? -rig.sh * 0.62 : rig.shFar * 0.5;
    const len = (1.9 + 0.45 * i) * k.reach * extra * (side < 0 ? 1 : 0.7 + 0.35 * k.asym);
    ribbon(a, ink.tendril, x, -0.5 + i * 0.05, side < 0 ? Math.PI - 0.6 : -0.35, len, 0.05 * k.wide,
      side < 0 ? 2.2 : 0.95, 0.8, side * m.curl * 1.5, 0.32 + 0.35 * m.energy, 1.25, m.flow * 0.9 + i * 2.1, 0.9);
    filaments(a, i, 0.16);
  }
  const petals = 6;
  for (let i = 0; i < petals; i++) {
    const t = i / (petals - 1);
    const x = -rig.sh * 0.55 + t * (rig.sh * 0.55 + rig.shFar * 0.45);
    const angle = -Math.PI / 2 + (t - 0.58 - 0.12 * k.asym) * 1.9 * k.open;
    const len = (0.95 + 0.5 * Math.sin(Math.PI * t) + 0.14 * Math.sin(i * 2.4 + k.asym * 5)) * k.reach;
    membrane(a, ink.back, x, -0.6, angle, len, 0.29 * k.wide, (t - 0.5) * (0.4 + 1.1 * m.curl) + m.sway * 0.35,
      m.flow * 0.6 + i * 1.9, 0.05 + 0.22 * m.deform, 0.95, 0.45, 0, (t - 0.5) * 0.6 * k.asym);
    if (i % 2 === 0) filaments(a, i + 2, 0.15);
  }
}

function kozmikFront(a: Attach): void {
  const { morph: m, g } = a, ink = inks(a.pal), k = motion(a);
  if (g.lv2 < 0.01) return;
  for (let side = -1; side <= 1; side += 2) {
    const i = side < 0 ? 4 : 11, x = bx(a, i), y = by(a, i);
    for (let j = 0; j < 3; j++) {
      const angle = side < 0 ? Math.PI + 0.35 - j * 0.42 * k.open : -0.35 + j * 0.42 * k.open;
      membrane(a, ink.front, x + side * 0.05, y + 0.02, angle, (0.62 + 0.12 * j) * k.reach * g.lv2, 0.2 * k.wide,
        side * (0.3 + 0.6 * m.curl), m.flow * 0.7 + j * 2.2, 0.05 + 0.2 * m.deform, 0.85 * g.lv2, 0.4, 0, side * 0.2);
    }
  }
}

// ─── GELGİT: water ribbons and jellyfish bells; a great bell halo with trailing tentacles at the advanced stage ───

function bell(a: Attach, cx: number, cy: number, r: number, squash: number, alpha: number, tentacles: number, tentacleLength: number, seed: number): void {
  const ctx = a.ctx, m = a.morph, pal = a.pal;
  if (alpha < 0.01 || r < 0.02) return;
  const breathe = 1 + 0.06 * Math.sin(m.flow * 1.6 + seed) + 0.1 * m.pulse;
  const rx = r * breathe, ry = r * squash * (2 - breathe);
  ctx.beginPath();
  ctx.moveTo(cx - rx, cy);
  ctx.bezierCurveTo(cx - rx, cy - ry * 1.35, cx + rx, cy - ry * 1.35, cx + rx, cy);
  const frills = 9;
  for (let i = 1; i <= frills; i++) {
    const u = i / frills, x = cx + rx - 2 * rx * u;
    const sag = Math.sin(Math.PI * u) * ry * 0.18 + Math.sin(u * 18 + m.flow * 3 + seed) * ry * 0.05 * (1 + m.deform);
    ctx.quadraticCurveTo(x + rx / frills, cy + sag + ry * 0.12, x, cy + sag);
  }
  ctx.closePath();
  const g = ctx.createRadialGradient(cx, cy - ry * 0.7, 0, cx, cy - ry * 0.3, rx * 1.2);
  g.addColorStop(0, hsla(pal.c.root, 0.55 * alpha));
  g.addColorStop(0.5, hsla(pal.c.mid, 0.28 * alpha));
  g.addColorStop(1, hsla(pal.c.tip, 0.05 * alpha));
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = a.d.alpha;
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = pal.rim;
  ctx.lineWidth = a.d.px * 1.2;
  ctx.globalAlpha = a.d.alpha * 0.8 * alpha;
  ctx.stroke();
  ctx.beginPath();
  for (let i = 1; i < 6; i++) {
    const u = i / 6;
    ctx.moveTo(cx + (u - 0.5) * rx * 0.3, cy - ry * 0.95);
    ctx.quadraticCurveTo(cx + (u - 0.5) * rx * 1.3, cy - ry * 0.75, cx + (u - 0.5) * rx * 1.9, cy + ry * 0.05);
  }
  ctx.strokeStyle = pal.vein;
  ctx.lineWidth = a.d.px * 0.7;
  ctx.globalAlpha = a.d.alpha * 0.3 * alpha;
  ctx.stroke();
  const ink = inks(pal).tendril;
  for (let i = 0; i < tentacles; i++) {
    const u = tentacles > 1 ? i / (tentacles - 1) : 0.5;
    const x = cx - rx * 0.85 + 1.7 * rx * u;
    ribbon(a, ink, x, cy + ry * 0.12, Math.PI / 2 + (u - 0.5) * 0.5, tentacleLength * (0.7 + 0.45 * hash01(seed * 31 + i)),
      0.022 + 0.012 * m.mass, Math.PI / 2 + m.sway * 0.4 + (u - 0.5) * 0.3, 1.2, (u - 0.5) * m.curl * 1.2,
      0.3 + 0.3 * m.energy, 1.6, m.flow * 1.3 + i * 1.1 + seed, alpha, 0.3);
  }
}

function gelgitBack(a: Attach): void {
  const { rig, morph: m, g } = a, ink = inks(a.pal), k = motion(a);
  if (g.lv3 > 0.01) {
    bell(a, rig.hx - 0.12, rig.hy - 0.38, (1.05 + 0.18 * m.mass) * (0.4 + 0.6 * g.lv3), 0.62, 0.85 * g.lv3,
      a.quality > 0 ? 9 : 6, (2.6 + 0.8 * m.reach) * g.unfold * g.lv3, 3);
  }
  const ribbons = 4 + Math.round(2 * g.lv1);
  for (let i = 0; i < ribbons; i++) {
    const t = ribbons > 1 ? i / (ribbons - 1) : 0.5;
    const x = -rig.sh * 0.5 + t * (rig.sh * 0.5 + rig.shFar * 0.42);
    const len = (1.9 + 0.6 * Math.sin(i * 1.7 + k.asym * 3)) * k.reach * (i >= 4 ? g.lv1 : 1);
    flowMembrane(a, ink.front, x, -0.62, -Math.PI / 2 + (t - 0.62) * 1.7 * k.open, len, 0.17 * k.wide,
      Math.PI / 2 + (t - 0.5) * 1.1 + m.sway * 0.5, 0.75, (t - 0.5) * m.curl * 1.3, 0.3 + 0.35 * m.energy, 0.9,
      m.flow * 0.75 + i * 1.6, 0.12 + 0.3 * m.deform, 0.75);
    if (i % 2) filaments(a, i, 0.13);
  }
}

function gelgitFront(a: Attach): void {
  const { morph: m, g } = a;
  if (g.lv2 < 0.01) return;
  for (let side = -1; side <= 1; side += 2) {
    const i = side < 0 ? 3 : 12;
    bell(a, bx(a, i) + side * 0.06, by(a, i) - 0.02, (0.3 + 0.06 * m.mass) * (0.5 + 0.5 * g.lv2), 0.55, 0.9 * g.lv2, 5,
      (0.9 + 0.5 * m.reach) * g.unfold * g.lv2, side < 0 ? 11 : 17);
  }
}

// ─── FIRTINA: rotating spiral arms around the body, a storm vortex and lightning ───

const SPIRAL_POINTS = 44;

function spiralPoint(a: Attach, arm: number, arms: number, u: number, out: { x: number; y: number; z: number }): void {
  const m = a.morph;
  const th = m.flow * 0.55 + (arm * TAU) / arms + u * (2.5 + 1.8 * m.curl);
  const r = 0.35 + u * (2.1 + 0.9 * m.reach + 0.4 * m.spread) * a.g.unfold;
  out.x = Math.cos(th) * r * 1.08;
  out.y = -0.4 + Math.sin(th) * r * 0.46 - u * 0.25;
  out.z = Math.sin(th);
}
const sp = { x: 0, y: 0, z: 0 };

function spiralArms(a: Attach, front: boolean): void {
  const ctx = a.ctx, m = a.morph, pal = a.pal, arms = 3 + Math.round(2 * a.g.lv1);
  ctx.globalCompositeOperation = 'lighter';
  for (let arm = 0; arm < arms; arm++) {
    ctx.beginPath();
    let open = false;
    for (let j = 0; j <= SPIRAL_POINTS; j++) {
      spiralPoint(a, arm, arms, j / SPIRAL_POINTS, sp);
      const visible = front ? sp.z > 0.05 : true;
      if (!visible) { open = false; continue; }
      if (!open) { ctx.moveTo(sp.x, sp.y); open = true; } else ctx.lineTo(sp.x, sp.y);
    }
    ctx.strokeStyle = front ? pal.rim : pal.rimSoft;
    ctx.lineWidth = a.d.px * (front ? 1.4 : 5 + 5 * m.mass);
    ctx.globalAlpha = a.d.alpha * (front ? 0.55 + 0.35 * m.energy : 0.12 + 0.12 * m.energy);
    ctx.stroke();
    if (!front) {
      ctx.lineWidth = a.d.px * 1.2;
      ctx.globalAlpha = a.d.alpha * (0.45 + 0.4 * m.energy);
      ctx.stroke();
    }
  }
  ctx.globalCompositeOperation = 'source-over';
}

function lightning(a: Attach, x: number, y: number, angle: number, length: number, slot: number, alpha: number): void {
  const ctx = a.ctx, seed = a.identity.seed, epoch = Math.floor(a.time * 11);
  const steps = 9, step = length / steps;
  let px = x, py = y, heading = angle;
  ctx.beginPath();
  ctx.moveTo(px, py);
  for (let i = 1; i <= steps; i++) {
    heading = angle + (hash01(seed + slot * 97 + i * 13 + epoch * 7919) - 0.5) * 1.3;
    px += Math.cos(heading) * step;
    py += Math.sin(heading) * step;
    ctx.lineTo(px, py);
    if (i === 3 || i === 6) {
      const bh = heading + (hash01(seed + slot * 7 + i + epoch * 31) > 0.5 ? 0.8 : -0.8);
      let qx = px, qy = py;
      for (let k = 1; k <= 3; k++) {
        qx += Math.cos(bh + (hash01(epoch * 17 + k + i * 5 + slot) - 0.5)) * step * 0.7;
        qy += Math.sin(bh + (hash01(epoch * 23 + k + i * 3 + slot) - 0.5)) * step * 0.7;
        ctx.lineTo(qx, qy);
      }
      ctx.moveTo(px, py);
    }
  }
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = hsla(a.pal.accent, 1, 10);
  ctx.lineWidth = a.d.px * 5;
  ctx.globalAlpha = a.d.alpha * 0.15 * alpha;
  ctx.stroke();
  ctx.strokeStyle = hsla(a.pal.c.core, 1);
  ctx.lineWidth = a.d.px * 1.2;
  ctx.globalAlpha = a.d.alpha * 0.9 * alpha;
  ctx.stroke();
  ctx.globalCompositeOperation = 'source-over';
}

function firtinaBack(a: Attach): void {
  const { ctx, morph: m, g, pal } = a;
  if (g.lv2 > 0.01) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = pal.rimSoft;
    const rings = a.quality > 0 ? 16 : 10, spin = m.flow * 0.32;
    for (let i = 0; i < rings; i++) {
      const r = (0.75 + i * 0.16) * (1 + 0.25 * m.spread) * (0.4 + 0.6 * g.lv2);
      const start = spin * (1.5 - i * 0.05) + i * 0.9, sweep = 1 + 1.4 * hash01(i * 7 + a.identity.seed);
      ctx.beginPath();
      ctx.ellipse(0, -0.75, r * 1.15, r * 0.5, -0.12, start, start + sweep);
      ctx.lineWidth = a.d.px * (0.8 + 1.2 * hash01(i * 3));
      ctx.globalAlpha = a.d.alpha * g.lv2 * (0.1 + 0.2 * m.energy) * (1 - i / rings * 0.6);
      ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';
  }
  spiralArms(a, false);
  const ink = inks(pal);
  for (let side = -1; side <= 1; side += 2) {
    const x = side < 0 ? -a.rig.sh * 0.7 : a.rig.shFar * 0.6;
    for (let j = 0; j < 2; j++) {
      ribbon(a, ink.tendril, x, -0.5, side < 0 ? -2.4 - j * 0.5 : -0.7 + j * 0.5, (1.1 + 0.4 * j) * motion(a).reach, 0.05,
        side < 0 ? -2.9 : -0.25, 0.6, side * (1.6 + 1.4 * m.curl), 0.45 + 0.4 * m.energy, 1.8, m.flow * 1.6 + j * 2 + side, 0.85);
      filaments(a, j + (side > 0 ? 2 : 0), 0.14);
    }
  }
  if (g.lv3 > 0.01) {
    const flicker = Math.max(m.pulse, hash01(Math.floor(a.time * 11) + a.identity.seed) > 0.7 - 0.4 * m.energy ? 0.6 : 0);
    if (flicker > 0.05) {
      const reach = (1.5 + 0.8 * m.reach) * g.lv3;
      lightning(a, bx(a, 4), by(a, 4), -2.5, reach, 1, flicker * g.lv3);
      lightning(a, bx(a, 11), by(a, 11), -0.65, reach * 0.9, 2, flicker * g.lv3);
      lightning(a, headX(a.rig, -0.1, -0.5), headY(a.rig, -0.1, -0.5), -1.75, reach * 0.8, 3, flicker * g.lv3 * 0.8);
    }
  }
}

function firtinaFront(a: Attach): void {
  spiralArms(a, true);
}

// ─── YANKI: echo shells of the whole silhouette, sound-wave appendages and voice arcs ───

function yankiBack(a: Attach): void {
  const { ctx, rig, morph: m, g, pal } = a, k = motion(a);
  const shells = 2 + Math.round(g.lv1) + Math.round(g.lv2) + Math.round(g.lv3);
  const beat = (m.flow * 0.42) % 1;
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < shells; i++) {
    const p = (i + beat) / shells;
    const scale = 1.05 + p * (0.4 + 0.35 * m.spread + 0.25 * m.pulse) * a.g.unfold;
    ctx.save();
    ctx.translate(0, -0.75);
    ctx.scale(scale, scale);
    ctx.translate(0, 0.75);
    silhouettePath(ctx, rig);
    const fade = ctx.createLinearGradient(0, -2.2, 0, 1);
    fade.addColorStop(0, hsla(pal.c.rim2, 1));
    fade.addColorStop(0.75, hsla(pal.c.rim, 0.6));
    fade.addColorStop(1, hsla(pal.c.rim, 0));
    ctx.strokeStyle = fade;
    ctx.lineWidth = (a.d.px * (1 + 2.5 * (1 - p))) / scale;
    ctx.globalAlpha = a.d.alpha * (1 - p) * (0.25 + 0.55 * m.energy);
    ctx.stroke();
    ctx.restore();
  }
  const amp = (0.05 + 0.24 * m.energy) * (1 + 0.6 * m.pulse), freq = 2.2 + 2.8 * m.curl;
  const waves = 2 + Math.round(g.lv1) + Math.round(2 * g.lv3);
  for (let side = -1; side <= 1; side += 2) {
    const x0 = side < 0 ? bx(a, 3) : bx(a, 12), y0 = side < 0 ? by(a, 3) : by(a, 12);
    for (let j = 0; j < waves; j++) {
      const wing = j >= 3 ? 1 : 0;
      const len = (1.5 + 0.35 * j) * k.reach * (side < 0 ? 1 : 0.85) * (j >= 2 ? Math.max(g.lv1, g.lv3) : 1);
      const lift = wing ? -0.35 - 0.22 * (j - 3) : 0.06 * j;
      ctx.beginPath();
      for (let s = 0; s <= 40; s++) {
        const u = s / 40;
        const x = x0 + side * u * len * Math.cos(lift);
        const y = y0 - 0.05 + j * 0.14 + u * len * Math.sin(lift) + amp * Math.sin(u * freq * TAU - m.flow * 2.4 - j) * u * (1 + j * 0.15);
        if (s === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      const gr = ctx.createLinearGradient(x0, y0, x0 + side * len, y0);
      gr.addColorStop(0, hsla(pal.c.rim, 0.95));
      gr.addColorStop(1, hsla(pal.c.rim2, 0));
      ctx.strokeStyle = gr;
      ctx.lineWidth = a.d.px * (1.3 + 1.5 * m.mass);
      ctx.globalAlpha = a.d.alpha * (0.7 - j * 0.07);
      ctx.stroke();
      if (g.lv2 > 0.01) {
        const nodes = sprite(pal.spark);
        for (let s = 1; s <= 4; s++) {
          const u = (s - 0.25) / freq;
          if (u > 1) break;
          const x = x0 + side * u * len * Math.cos(lift);
          const y = y0 - 0.05 + j * 0.14 + u * len * Math.sin(lift) + amp * Math.sin(u * freq * TAU - m.flow * 2.4 - j) * u * (1 + j * 0.15);
          drawSprite(ctx, nodes, x, y, a.d.px * (3 + 4 * m.energy), a.d.alpha * 0.6 * g.lv2);
        }
      }
    }
  }
  if (g.lv2 > 0.01) {
    const ink = inks(pal);
    for (let side = -1; side <= 1; side += 2) {
      const i = side < 0 ? 4 : 11;
      for (let j = 0; j < 3; j++) {
        const breathe = 1 + 0.12 * Math.sin(m.flow * 1.4 - j * 0.9) + 0.15 * m.pulse;
        membrane(a, ink.back, bx(a, i), by(a, i) - 0.04, side < 0 ? -2.55 - j * 0.28 : -0.6 + j * 0.28,
          (0.7 + 0.22 * j) * breathe * k.reach * g.lv2, 0.13 * k.wide, side * 0.5, m.flow + j, 0.04, 0.8 * g.lv2, 0.5);
      }
    }
  }
  ctx.globalCompositeOperation = 'source-over';
}

function yankiFront(a: Attach): void {
  const { ctx, rig, morph: m, pal } = a;
  if (m.energy < 0.02) return;
  const mx = headX(rig, rig.local[12] + 0.06, rig.local[13]), my = headY(rig, rig.local[12] + 0.06, rig.local[13]);
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = pal.rim;
  for (let i = 0; i < 4; i++) {
    const p = (i + ((m.flow * 0.9) % 1)) / 4, r = 0.08 + p * 0.55;
    ctx.beginPath();
    ctx.arc(mx, my, r, rig.ha - 0.55, rig.ha + 0.55);
    ctx.lineWidth = a.d.px * 1.4;
    ctx.globalAlpha = a.d.alpha * (1 - p) * (0.2 + 0.7 * m.energy);
    ctx.stroke();
  }
  ctx.globalCompositeOperation = 'source-over';
}

// ─── KIVILCIM: flame tongues, flame horns and jagged flame wings with embers ───

function kivilcimBack(a: Attach): void {
  const { rig, morph: m, g, time } = a, ink = inks(a.pal), k = motion(a);
  if (g.lv3 > 0.01) {
    for (let side = -1; side <= 1; side += 2) {
      for (let j = 0; j < 5; j++) {
        const angle = side < 0 ? -2.0 - j * 0.2 * k.open : -1.1 + j * 0.2 * k.open;
        const flicker = 1 + 0.12 * Math.sin(time * 8 + j * 1.7 + side) * (0.4 + m.energy);
        membrane(a, ink.flameInk, side * 0.2, -0.5, angle, (1.9 - j * 0.2) * k.reach * flicker * (0.3 + 0.7 * g.lv3),
          (0.24 - j * 0.02) * k.wide, side * (0.35 + 0.5 * m.curl), time * 3 + j, 0.05, 0.7 * g.lv3, 0.3, 0.22 + 0.25 * m.shimmer, 0, true);
      }
    }
  }
  if (g.lv2 > 0.01) {
    for (let j = 0; j < 2; j++) {
      const lx = j ? -0.05 : 0.14, ly = j ? -0.55 : -0.5;
      ribbon(a, ink.flame, headX(rig, lx, ly), headY(rig, lx, ly), rig.ha - 2.0 - j * 0.35, (0.75 + 0.2 * j) * k.reach * g.lv2,
        0.07 * k.wide, -Math.PI / 2 - 0.9, 1.2, -1.2 - m.curl, 0.12, 1.4, time * 4 + j, g.lv2);
    }
  }
  const tongues = 3 + Math.round(2 * g.lv1);
  for (let side = -1; side <= 1; side += 2) {
    for (let j = 0; j < tongues; j++) {
      const u = (j + 0.5) / tongues;
      const x = side < 0 ? -rig.sh * (0.35 + 0.6 * u) : rig.shFar * (0.35 + 0.6 * u);
      const y = -0.56 + 0.12 * u;
      const flicker = 0.75 + 0.35 * Math.sin(time * 9 + j * 2.3 + side * 1.1) * (0.3 + m.energy);
      ribbon(a, ink.flame, x, y, -Math.PI / 2 + side * 0.3, (0.5 + 0.45 * Math.sin(Math.PI * u)) * k.reach * flicker,
        0.09 * k.wide, -Math.PI / 2 + side * 0.15 + m.sway * 0.4, 2.4, side * m.curl, 0.25 + 0.3 * m.energy, 1.9,
        time * (6 + 4 * m.energy) + j * 1.3, 0.95);
      if (j === tongues - 1) filaments(a, j + (side > 0 ? 4 : 0), 0.12);
    }
  }
}

function kivilcimFront(a: Attach): void {
  const { rig, morph: m, g, time } = a, ink = inks(a.pal);
  if (g.lv1 < 0.01) return;
  for (let side = -1; side <= 1; side += 2) {
    for (let j = 0; j < 3; j++) {
      const y = -0.1 + j * 0.3, x = side < 0 ? -rig.sh * 1.04 : rig.shFar * 1.02;
      ribbon(a, ink.flame, x, y, -Math.PI / 2 + side * 0.9, (0.28 + 0.2 * m.energy) * g.lv1, 0.05, -Math.PI / 2 + side * 0.4,
        3, 0, 0.3, 2, time * 8 + j * 2 + side, 0.8 * g.lv1);
    }
  }
}

// ─── Head accessories (identity variants) ───

function diadem(a: Attach): void {
  const { ctx, rig, pal, morph: m } = a;
  ctx.save();
  ctx.translate(rig.hx, rig.hy);
  ctx.rotate(rig.ha);
  ctx.beginPath();
  ctx.moveTo(0.36, -0.36);
  ctx.quadraticCurveTo(0.2, -0.36, 0.06, -0.24);
  ctx.strokeStyle = pal.rim;
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineWidth = a.d.px * 1.6;
  ctx.globalAlpha = a.d.alpha * 0.9;
  ctx.stroke();
  drawSprite(ctx, sprite(a.pal.accent, true), 0.36, -0.355, 0.05 + 0.04 * m.energy + 0.05 * m.pulse, a.d.alpha);
  ctx.restore();
}

function crown(a: Attach): void {
  const { rig, morph: m, g } = a, ink = inks(a.pal);
  for (let i = 0; i < 5; i++) {
    const s = 0.04 + i * 0.12;
    const lx = 0.3 - s * 0.9, ly = -0.47 - Math.sin(Math.PI * (0.2 + s)) * 0.08;
    const len = (0.22 + 0.14 * Math.sin(Math.PI * (i / 4))) * (1 + 0.5 * g.lv3) * (0.9 + 0.3 * m.pulse);
    ribbon(a, ink.tendril, headX(rig, lx, ly), headY(rig, lx, ly), rig.ha - 1.75 - (i - 2) * 0.18, len, 0.035, -Math.PI / 2,
      0.4, 0, 0.05, 1, m.flow + i, 1);
    drawSprite(a.ctx, sprite(a.pal.spark), tip.x, tip.y, 0.04 + 0.03 * m.shimmer, a.d.alpha * 0.8);
  }
}

function fins(a: Attach): void {
  const { rig, morph: m, g } = a, ink = inks(a.pal);
  for (let j = 0; j < 3; j++) {
    membrane(a, j ? ink.back : ink.front, headX(rig, -0.06, -0.02 + j * 0.05), headY(rig, -0.06, -0.02 + j * 0.05),
      rig.ha + Math.PI + 0.35 - j * 0.32, (0.42 + 0.1 * j) * (0.8 + 0.4 * m.reach) * (1 + 0.4 * g.lv3), 0.11, 0.3 + 0.6 * m.curl,
      m.flow + j * 1.4, 0.08 + 0.25 * m.deform, 0.85, 0.38);
  }
}

function horns(a: Attach): void {
  const { rig, morph: m, g } = a, ink = inks(a.pal);
  for (let j = 0; j < 2; j++) {
    const lx = j ? 0.02 : 0.2, ly = j ? -0.55 : -0.5;
    ribbon(a, ink.tendril, headX(rig, lx, ly), headY(rig, lx, ly), rig.ha - 1.9 - j * 0.3, (0.48 + 0.1 * j) * (1 + 0.35 * g.lv3),
      0.06 + 0.02 * m.mass, rig.ha - Math.PI + 0.2, 1.4, -0.6, 0.03, 1, m.flow, 1);
  }
}

function markings(a: Attach): void {
  const { ctx, rig, pal, morph: m, g } = a;
  ctx.save();
  ctx.translate(rig.hx, rig.hy);
  ctx.rotate(rig.ha);
  ctx.beginPath();
  for (let j = 0; j < 2; j++) {
    ctx.moveTo(rig.eyeX - 0.03 - j * 0.045, rig.eyeY + 0.06);
    ctx.quadraticCurveTo(rig.eyeX - 0.07 - j * 0.045, rig.eyeY + 0.16, rig.eyeX - 0.04 - j * 0.05, rig.eyeY + 0.26);
  }
  ctx.moveTo(0.36, -0.2);
  ctx.lineTo(0.3, -0.27);
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = hsla(pal.accent, 1, 6);
  ctx.lineWidth = a.d.px * 1.4;
  ctx.globalAlpha = a.d.alpha * (0.35 + 0.45 * m.energy + 0.2 * g.lv2);
  ctx.stroke();
  ctx.restore();
}

function halo(a: Attach): void {
  const { ctx, rig, pal, morph: m, g } = a;
  const cx = headX(rig, -0.12, -0.12), cy = headY(rig, -0.12, -0.12);
  const r = (0.68 + 0.08 * m.mass + 0.08 * m.pulse) * (1 + 0.2 * g.lv3);
  ctx.globalCompositeOperation = 'lighter';
  ctx.beginPath();
  ctx.ellipse(cx, cy, r, r * 0.97, rig.ha, 0, TAU);
  ctx.strokeStyle = pal.rimSoft;
  ctx.lineWidth = a.d.px * 7;
  ctx.globalAlpha = a.d.alpha * 0.1;
  ctx.stroke();
  ctx.strokeStyle = pal.rim;
  ctx.lineWidth = a.d.px * 1.3;
  ctx.globalAlpha = a.d.alpha * (0.5 + 0.3 * m.energy);
  ctx.stroke();
  const ticks = 24;
  ctx.beginPath();
  for (let i = 0; i < ticks; i++) {
    const t = (i / ticks) * TAU + m.flow * 0.2, inner = r * 0.92, outer = r * (i % 3 ? 0.97 : 1.06);
    ctx.moveTo(cx + Math.cos(t) * inner, cy + Math.sin(t) * inner);
    ctx.lineTo(cx + Math.cos(t) * outer, cy + Math.sin(t) * outer);
  }
  ctx.lineWidth = a.d.px;
  ctx.globalAlpha = a.d.alpha * 0.35;
  ctx.stroke();
  ctx.globalCompositeOperation = 'source-over';
}

/** Structures behind the body and head. */
export function drawBackStructures(a: Attach): void {
  switch (a.identity.archetype) {
    case 'kozmik': kozmikBack(a); break;
    case 'gelgit': gelgitBack(a); break;
    case 'firtina': firtinaBack(a); break;
    case 'yanki': yankiBack(a); break;
    case 'kivilcim': kivilcimBack(a); break;
  }
  if (a.style.accessory === 'halo') halo(a);
}

/** Structures over the body (drawn before the head). */
export function drawFrontStructures(a: Attach): void {
  switch (a.identity.archetype) {
    case 'kozmik': kozmikFront(a); break;
    case 'gelgit': gelgitFront(a); break;
    case 'firtina': firtinaFront(a); break;
    case 'yanki': yankiFront(a); break;
    case 'kivilcim': kivilcimFront(a); break;
  }
}

/** Accessories on the head (drawn after hair). */
export function drawAccessory(a: Attach): void {
  switch (a.style.accessory) {
    case 'diadem': diadem(a); break;
    case 'crown': crown(a); break;
    case 'fins': fins(a); break;
    case 'horns': horns(a); break;
    case 'markings': markings(a); break;
    case 'halo': break;
  }
}
