import { restingMorph } from '../entity/morphology';
import { hash01 } from '../entity/random';
import type { ArchetypeId, FrameState } from '../types';
import { atmosphereTexture } from './atmosphere';
import { drawAccessory, drawBackStructures, drawFrontStructures, type Attach, type Growth } from './attachments';
import { createRig, drawBody, drawCore, drawGhost, drawHead, drawVeins, poseRig } from './figure';
import { drawHairBack, drawHairCap, hairPaint, hidesEar } from './hair';
import { createPalette, drawSprite, hsla, sprite, type Palette } from './palette';
import { detail, easeOut, smooth, TAU } from './primitives';
import { SHOCK_LIFETIME, waveInfluence } from './propagation';
import { figureStyle, type FigureStyle } from './style';

export interface Frame { left: number; top: number; width: number; height: number }
interface Layout { cx: number; cy: number; scale: number }

const MOTES = 64, SPARKS = 48, SHOCKS = 6;
const GOLDEN = 2.39996323;

/**
 * Composes the entity layer (figure, structures, particles, shockwaves) and the
 * background. Simulation state advances in update(); draw calls are pure so the
 * same frame can be rendered again at another size for PNG export.
 */
export class Scene {
  private readonly rig = createRig();
  private readonly d = detail();
  private readonly rest = restingMorph();
  private pal: Palette = createPalette(null);
  private palKey = '';
  private style: FigureStyle | null = null;
  private styleKey = '';
  private generation = -1;
  private readonly growth: Growth = { lv1: 0, lv2: 0, lv3: 0, unfold: 0 };
  private readonly layout: Layout = { cx: 0, cy: 0, scale: 100 };
  private layoutReady = false;
  private clock = 0;
  private lastPulse = 0;
  private flash = 0;
  private readonly mr = new Float32Array(MOTES);
  private readonly ma = new Float32Array(MOTES);
  private readonly mw = new Float32Array(MOTES);
  private readonly mp = new Float32Array(MOTES);
  private readonly mx = new Float32Array(MOTES);
  private readonly my = new Float32Array(MOTES);
  private readonly me = new Float32Array(MOTES);
  private readonly sx = new Float32Array(SPARKS);
  private readonly sy = new Float32Array(SPARKS);
  private readonly svx = new Float32Array(SPARKS);
  private readonly svy = new Float32Array(SPARKS);
  private readonly sl = new Float32Array(SPARKS);
  private spark = 0;
  private readonly shockAge = new Float32Array(SHOCKS).fill(99);
  private readonly shockPower = new Float32Array(SHOCKS);
  private shock = 0;
  private background: HTMLCanvasElement | null = null;
  private backgroundKey = '';
  reducedMotion = false;

  constructor() {
    for (let i = 0; i < MOTES; i++) {
      this.mr[i] = 0.75 + 2.7 * Math.sqrt(hash01(i * 3 + 1));
      this.ma[i] = i * GOLDEN;
      this.mw[i] = (0.04 + 0.1 * hash01(i * 7 + 2)) * (i % 2 ? 1 : -1);
      this.mp[i] = hash01(i * 11 + 5);
    }
  }

  private archetype(state: FrameState): ArchetypeId | null { return state.identity?.archetype ?? null; }

  update(state: FrameState, dt: number): void {
    const step = Math.min(0.1, Math.max(0, dt)), m = state.morph, motion = this.reducedMotion ? 0.2 : 1;
    this.clock += step * (0.6 + 0.4 * motion);
    if (state.generation !== this.generation) {
      this.generation = state.generation;
      this.growth.lv1 = this.growth.lv2 = this.growth.lv3 = 0;
      this.sl.fill(0);
      this.shockAge.fill(99);
      this.lastPulse = 0;
    }
    const stage = state.evolution.stage, k = 1 - Math.exp(-step / 1.3);
    this.growth.lv1 += ((stage >= 1 ? 1 : 0) - this.growth.lv1) * k;
    this.growth.lv2 += ((stage >= 2 ? 1 : 0) - this.growth.lv2) * k;
    this.growth.lv3 += ((stage >= 3 ? 1 : 0) - this.growth.lv3) * k;
    this.growth.unfold = state.stage === 'alive' ? 1 : state.stage === 'emerging' ? easeOut((state.emergence - 0.42) / 0.58) : 0;
    if (m.pulse > this.lastPulse + 0.15 && state.stage !== 'seed') this.burst(m.pulse);
    this.lastPulse = m.pulse;
    if (state.stage === 'emerging' && state.emergence > 0.33 && state.emergence < 0.4 && this.flash < 0.5) { this.flash = 1; this.burst(1); }
    this.flash *= Math.exp(-step / 0.35);
    const arch = this.archetype(state), energy = m.energy;
    const spin = arch === 'firtina' ? 3 : arch === 'yanki' ? 0.8 : 1;
    const gather = state.stage === 'emerging' ? smooth(state.emergence / 0.33) * (1 - smooth((state.emergence - 0.36) / 0.2)) : 0;
    for (let i = 0; i < MOTES; i++) {
      this.ma[i] += this.mw[i] * step * (0.5 + 2.2 * energy) * spin * motion;
      this.me[i] *= Math.exp(-step / 0.6);
      let x: number, y: number;
      if (arch === 'kivilcim' || arch === 'gelgit') {
        const speed = arch === 'kivilcim' ? 0.12 + 0.45 * energy : 0.05 + 0.08 * energy;
        const rise = (this.mp[i] + this.clock * speed * (0.5 + (i % 5) / 5)) % 1;
        x = (hash01(i * 13) - 0.5) * 4.4 + Math.sin(this.clock * 0.9 + i) * (arch === 'gelgit' ? 0.18 : 0.08);
        y = 1.5 - rise * 4.6;
      } else {
        const breathe = arch === 'yanki' ? 0.18 * Math.sin(m.flow * 1.4) + 0.25 * m.pulse : 0.1 * Math.sin(this.clock * 0.5 + this.mp[i] * 6);
        const r = this.mr[i] * (1 + breathe + 0.2 * m.spread);
        x = Math.cos(this.ma[i]) * r * 1.22;
        y = -0.6 + Math.sin(this.ma[i]) * r * 0.82;
      }
      if (gather > 0) { x += (0 - x) * gather; y += (0 - y) * gather; }
      this.mx[i] = x;
      this.my[i] = y;
      for (let s = 0; s < SHOCKS; s++) {
        if (this.shockAge[s] > SHOCK_LIFETIME) continue;
        const radius = 0.3 + (this.shockAge[s] / SHOCK_LIFETIME) * 3.4;
        this.me[i] = Math.max(this.me[i], waveInfluence(Math.hypot(x, y + 0.2) * 1, radius, 0.35) * this.shockPower[s]);
      }
    }
    for (let i = 0; i < SPARKS; i++) {
      if (this.sl[i] <= 0) continue;
      this.sl[i] -= step;
      this.sx[i] += this.svx[i] * step;
      this.sy[i] += this.svy[i] * step;
      this.svx[i] *= Math.exp(-step * 1.6);
      this.svy[i] = this.svy[i] * Math.exp(-step * 1.6) - (arch === 'kivilcim' ? 0.6 * step : 0);
    }
    for (let s = 0; s < SHOCKS; s++) this.shockAge[s] += step;
  }

  private burst(power: number): void {
    this.shockAge[this.shock] = 0;
    this.shockPower[this.shock] = Math.min(1, 0.3 + power);
    this.shock = (this.shock + 1) % SHOCKS;
    const count = 8 + Math.round(10 * power);
    for (let k = 0; k < count; k++) {
      const i = this.spark;
      this.spark = (this.spark + 1) % SPARKS;
      const a = hash01(i * 17 + Math.floor(this.clock * 60)) * TAU, v = 1.2 + 2.6 * hash01(i * 29 + Math.floor(this.clock * 30));
      this.sx[i] = 0; this.sy[i] = 0;
      this.svx[i] = Math.cos(a) * v; this.svy[i] = Math.sin(a) * v * 0.8;
      this.sl[i] = 0.8 + 0.6 * hash01(i * 5);
    }
  }

  private fit(frame: Frame, out: Layout): void {
    out.scale = Math.max(24, Math.min(frame.height / 4.15, frame.width / 4.5));
    out.cx = frame.left + frame.width / 2;
    out.cy = frame.top + frame.height * 0.64;
  }

  private target: Layout = { cx: 0, cy: 0, scale: 100 };

  /** Smoothly follows the free screen area (it changes when panels appear). */
  place(frame: Frame, dt: number): void {
    this.fit(frame, this.target);
    if (!this.layoutReady) { Object.assign(this.layout, this.target); this.layoutReady = true; return; }
    const k = 1 - Math.exp(-Math.min(0.1, dt) / 0.35);
    this.layout.cx += (this.target.cx - this.layout.cx) * k;
    this.layout.cy += (this.target.cy - this.layout.cy) * k;
    this.layout.scale += (this.target.scale - this.layout.scale) * k;
  }

  private palette(state: FrameState): Palette {
    const id = state.identity, key = id ? `${id.archetype}:${id.hueShift}` : 'seed';
    if (key !== this.palKey) { this.palKey = key; this.pal = createPalette(id?.archetype ?? null, id?.hueShift ?? 0); }
    return this.pal;
  }

  /** Background in device pixels: baked gradient, nebula and stars, plus a live aura in the entity colours. */
  drawBackground(ctx: CanvasRenderingContext2D, width: number, height: number, ratio: number, state: FrameState, layout?: Layout): void {
    const W = Math.round(width * ratio), H = Math.round(height * ratio), key = `${W}x${H}`;
    if (!this.background || this.backgroundKey !== key) { this.background = bake(W, H); this.backgroundKey = key; }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.drawImage(this.background, 0, 0);
    const l = layout ?? this.layout, pal = this.palette(state), m = state.morph;
    const cx = l.cx * ratio, cy = (l.cy - 0.7 * l.scale) * ratio, r = 3.8 * l.scale * ratio;
    const aura = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    const strength = state.identity ? 0.1 + 0.14 * m.energy + 0.08 * this.growth.lv3 : 0.05 + 0.06 * m.energy;
    aura.addColorStop(0, hsla(pal.halo, strength));
    aura.addColorStop(0.5, hsla(pal.c.tip, strength * 0.45));
    aura.addColorStop(1, hsla(pal.c.tip, 0));
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = aura;
    ctx.fillRect(0, 0, W, H);
    const star = sprite([220, 60, 92]);
    for (let i = 0; i < 46; i++) {
      const x = hash01(i * 31 + 7) * W, y = hash01(i * 47 + 3) * H;
      const tw = 0.25 + 0.75 * Math.pow(Math.sin(this.clock * (0.6 + hash01(i) * 1.4) + i), 2);
      drawSprite(ctx, star, x, y, (1.5 + 2.5 * hash01(i * 5)) * ratio, tw * 0.8);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  drawVignette(ctx: CanvasRenderingContext2D, width: number, height: number, ratio: number): void {
    const W = width * ratio, H = height * ratio;
    const g = ctx.createRadialGradient(W / 2, H * 0.45, Math.min(W, H) * 0.35, W / 2, H * 0.5, Math.hypot(W, H) * 0.62);
    g.addColorStop(0, 'rgba(3,3,10,0)');
    g.addColorStop(1, 'rgba(3,3,10,0.72)');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  /** Layout for an export frame without the UI insets. */
  exportLayout(width: number, height: number): Layout {
    const l: Layout = { cx: 0, cy: 0, scale: 1 };
    this.fit({ left: 0, top: height * 0.04, width, height: height * 0.94 }, l);
    return l;
  }

  /** The luminous layer on a transparent canvas. */
  drawEntity(ctx: CanvasRenderingContext2D, ratio: number, state: FrameState, quality: number, layout?: Layout): void {
    const l = layout ?? this.layout, pal = this.palette(state), id = state.identity;
    const m = state.stage === 'seed' && state.source === 'idle' ? this.rest : state.morph;
    const mirror = id ? id.mirror : 1;
    ctx.setTransform(ratio * l.scale * mirror, 0, 0, ratio * l.scale, ratio * l.cx, ratio * l.cy);
    ctx.lineJoin = 'round';
    const d = this.d, motion = this.reducedMotion ? 0.2 : 1;
    d.px = 1 / l.scale; d.time = this.clock; d.quality = quality; d.alpha = 1; d.phase = 0;
    d.branching = m.branching; d.shimmer = m.shimmer; d.glow = 0.3 + 0.7 * m.energy; d.veins = quality > 1 ? 3 : quality > 0 ? 2 : 0;

    if (!id || state.stage === 'emerging') {
      const e = state.stage === 'emerging' ? state.emergence : 0;
      poseRig(this.rig, 0.5, -0.08, m, this.clock, motion);
      const ghost = state.stage === 'analyzing' ? 0.22 + 0.4 * state.analysis + 0.25 * m.energy
        : state.stage === 'emerging' ? 0.6 * (1 - smooth((e - 0.15) / 0.3)) : 0.2 + 0.06 * Math.sin(this.clock * 0.8);
      this.drawMotes(ctx, pal, m.energy, state.stage === 'seed' ? 0.55 : 0.8);
      drawGhost(ctx, this.rig, pal, d, ghost, this.clock);
      const seedCore = state.stage === 'emerging' ? 0.6 + 1.4 * smooth(e / 0.33) : 0.35 + 0.35 * state.analysis + 0.6 * m.energy;
      drawCore(ctx, pal, null, m, d, this.clock, Math.min(1.6, seedCore));
      if (state.stage === 'analyzing' || state.preparing) this.drawAnalysisRing(ctx, state, pal);
      if (state.stage !== 'emerging' || !id) { this.drawFlash(ctx, pal); return; }
    }
    if (!id) return;
    this.drawLiving(ctx, state, pal, quality, motion);
    this.drawFlash(ctx, pal);
  }

  private drawLiving(ctx: CanvasRenderingContext2D, state: FrameState, pal: Palette, quality: number, motion: number): void {
    const id = state.identity!, m = state.morph, d = this.d;
    const styleKey = `${id.id}:${id.form}:${id.variant}`;
    if (!this.style || styleKey !== this.styleKey) { this.style = figureStyle(id); this.styleKey = styleKey; }
    const style = this.style;
    const e = state.stage === 'emerging' ? state.emergence : 1;
    const reveal = smooth((e - 0.3) / 0.4);
    poseRig(this.rig, style.masculinity, style.headTilt, m, this.clock, motion);
    ctx.save();
    if (e < 1) {
      ctx.beginPath();
      ctx.arc(0, -0.6, 0.2 + 4.6 * easeOut((e - 0.3) / 0.55), 0, TAU);
      ctx.clip();
    }
    d.alpha = reveal;
    this.drawShocks(ctx, pal);
    this.drawMotes(ctx, pal, m.energy, 0.7 + 0.3 * this.growth.lv3);
    const a: Attach = { ctx, rig: this.rig, pal, morph: m, identity: id, style, d, time: this.clock, g: this.growth, quality };
    const paint = hairPaint(id.archetype);
    drawBackStructures(a);
    drawHairBack(ctx, this.rig, id.seed, style.hair, pal, m, d, this.clock, this.growth.unfold, paint, quality);
    drawBody(ctx, this.rig, pal, d, m.energy);
    const veinAlpha = d.alpha;
    d.alpha = veinAlpha * (0.3 + 0.55 * m.energy + 0.15 * this.growth.lv2);
    drawVeins(ctx, this.rig, id.seed, pal, d, (1 + 1.2 * this.growth.lv2 + 2.2 * m.branching) * this.growth.unfold + 0.3, m.sway);
    d.alpha = veinAlpha;
    drawCore(ctx, pal, id.archetype, m, d, this.clock, 1 + 0.6 * this.flash);
    drawFrontStructures(a);
    drawHead(ctx, this.rig, style, pal, d, m.energy, !hidesEar(style.hair));
    drawHairCap(ctx, this.rig, style.hair, pal, m, d, this.clock, paint);
    drawAccessory(a);
    this.drawSparks(ctx, pal);
    ctx.restore();
    d.alpha = 1;
  }

  private drawMotes(ctx: CanvasRenderingContext2D, pal: Palette, energy: number, amount: number): void {
    const d = this.d, count = Math.round(MOTES * (d.quality > 0 ? 1 : 0.6) * Math.min(1, amount + 0.2));
    ctx.globalCompositeOperation = 'lighter';
    if (d.quality > 0) {
      ctx.beginPath();
      for (let i = 0; i < count; i++) {
        for (let j = i + 1; j < count; j++) {
          const dx = this.mx[i] - this.mx[j], dy = this.my[i] - this.my[j];
          if (dx * dx + dy * dy < 0.36) { ctx.moveTo(this.mx[i], this.my[i]); ctx.lineTo(this.mx[j], this.my[j]); }
        }
      }
      ctx.strokeStyle = pal.line;
      ctx.lineWidth = d.px * 0.6;
      ctx.globalAlpha = d.alpha * amount * (0.05 + 0.2 * energy);
      ctx.stroke();
    }
    const image = sprite(pal.spark);
    for (let i = 0; i < count; i++) {
      const tw = 0.4 + 0.6 * Math.pow(Math.sin(this.clock * (0.7 + this.mp[i]) + i), 2);
      drawSprite(ctx, image, this.mx[i], this.my[i], d.px * (2.5 + 3 * this.mp[i] + 6 * this.me[i] + 3 * energy),
        d.alpha * amount * (0.3 + 0.4 * tw + 0.6 * this.me[i]));
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  private drawShocks(ctx: CanvasRenderingContext2D, pal: Palette): void {
    const d = this.d;
    ctx.globalCompositeOperation = 'lighter';
    for (let s = 0; s < SHOCKS; s++) {
      const age = this.shockAge[s];
      if (age > SHOCK_LIFETIME) continue;
      const t = age / SHOCK_LIFETIME, r = 0.3 + t * 3.4, fade = (1 - t) * (1 - t) * this.shockPower[s];
      ctx.beginPath();
      ctx.ellipse(0, -0.2, r * 1.15, r * 0.86, 0, 0, TAU);
      ctx.strokeStyle = pal.rimSoft;
      ctx.lineWidth = d.px * 10 * (1 - t);
      ctx.globalAlpha = d.alpha * fade * 0.12;
      ctx.stroke();
      ctx.strokeStyle = pal.rim;
      ctx.lineWidth = d.px * 1.4;
      ctx.globalAlpha = d.alpha * fade * 0.7;
      ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  private drawSparks(ctx: CanvasRenderingContext2D, pal: Palette): void {
    const d = this.d;
    ctx.globalCompositeOperation = 'lighter';
    ctx.beginPath();
    for (let i = 0; i < SPARKS; i++) {
      if (this.sl[i] <= 0) continue;
      ctx.moveTo(this.sx[i], this.sy[i]);
      ctx.lineTo(this.sx[i] - this.svx[i] * 0.05, this.sy[i] - this.svy[i] * 0.05);
    }
    ctx.strokeStyle = hsla(pal.c.core, 1);
    ctx.lineWidth = d.px * 1.6;
    ctx.globalAlpha = 0.85;
    ctx.stroke();
    const image = sprite(pal.spark);
    for (let i = 0; i < SPARKS; i++) {
      if (this.sl[i] > 0) drawSprite(ctx, image, this.sx[i], this.sy[i], d.px * 5, Math.min(1, this.sl[i]));
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  private drawFlash(ctx: CanvasRenderingContext2D, pal: Palette): void {
    if (this.flash < 0.02) return;
    ctx.globalCompositeOperation = 'lighter';
    drawSprite(ctx, sprite(pal.halo), 0, -0.3, 2.6 + 1.5 * (1 - this.flash), this.flash * 0.8);
    drawSprite(ctx, sprite(pal.core, true), 0, 0, 0.9, this.flash);
    ctx.globalCompositeOperation = 'source-over';
  }

  private drawAnalysisRing(ctx: CanvasRenderingContext2D, state: FrameState, pal: Palette): void {
    const d = this.d, wave = state.waveform, n = wave.length;
    ctx.globalCompositeOperation = 'lighter';
    ctx.beginPath();
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * TAU - Math.PI / 2, r = 0.58 + Math.max(-0.25, Math.min(0.25, wave[i % n] * 0.6));
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r); else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.strokeStyle = pal.rim;
    ctx.lineWidth = d.px * 1.2;
    ctx.globalAlpha = 0.55 + 0.4 * state.morph.energy;
    ctx.stroke();
    ctx.beginPath();
    if (state.preparing) {
      const a0 = this.clock * 2.2;
      ctx.arc(0, 0, 0.74, a0, a0 + TAU * (0.15 + 0.6 * state.calibration));
      ctx.globalAlpha = 0.35 + 0.25 * Math.sin(this.clock * 4);
    } else {
      ctx.arc(0, 0, 0.74, -Math.PI / 2, -Math.PI / 2 + TAU * state.analysis);
      ctx.globalAlpha = 0.9;
    }
    ctx.strokeStyle = pal.css;
    ctx.lineWidth = d.px * 2.4;
    ctx.stroke();
    ctx.globalCompositeOperation = 'source-over';
  }
}

function bake(W: number, H: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, W);
  canvas.height = Math.max(1, H);
  const g = canvas.getContext('2d')!;
  const base = g.createRadialGradient(W / 2, H * 0.42, 0, W / 2, H * 0.5, Math.hypot(W, H) * 0.6);
  base.addColorStop(0, '#141128');
  base.addColorStop(0.45, '#0b0a18');
  base.addColorStop(1, '#050509');
  g.fillStyle = base;
  g.fillRect(0, 0, W, H);
  g.globalAlpha = 0.55;
  g.globalCompositeOperation = 'lighter';
  g.drawImage(atmosphereTexture(Math.max(1, Math.round(W / 2)), Math.max(1, Math.round(H / 2))), 0, 0, W, H);
  g.globalAlpha = 1;
  const count = Math.round((W * H) / 9000);
  for (let i = 0; i < count; i++) {
    const x = hash01(i * 13 + 1) * W, y = hash01(i * 29 + 2) * H, s = hash01(i * 7 + 3);
    g.fillStyle = `rgba(${200 + 55 * s | 0},${210 + 40 * s | 0},255,${0.15 + 0.5 * s * s})`;
    g.fillRect(x, y, s > 0.92 ? 2 : 1, s > 0.92 ? 2 : 1);
  }
  return canvas;
}
