import type { ExperienceController } from '../experience/ExperienceController';
import type { FrameState } from '../types';
import { overlay, updateOverlay } from './overlay';
import { Scene } from './scene';
import { VISUAL_CONFIG } from './visualConfig';

/** Single requestAnimationFrame loop: controller frame → scene → entity layer + bloom → screen. */
export class CanvasRenderer {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly layer = document.createElement('canvas');
  private readonly layerCtx: CanvasRenderingContext2D;
  private readonly bloom = document.createElement('canvas');
  private readonly bloomCtx: CanvasRenderingContext2D;
  private readonly scene = new Scene();
  private readonly observer: ResizeObserver;
  private readonly motion = matchMedia('(prefers-reduced-motion: reduce)');
  private raf = 0;
  private width = 1;
  private height = 1;
  private ratio = 1;
  private last = -1;
  private quality: number;
  private readonly locked: boolean;
  private slow = 0;
  private state: FrameState | null = null;

  constructor(private readonly canvas: HTMLCanvasElement, private readonly controller: ExperienceController) {
    const ctx = canvas.getContext('2d', { alpha: false });
    const layerCtx = this.layer.getContext('2d');
    const bloomCtx = this.bloom.getContext('2d');
    if (!ctx || !layerCtx || !bloomCtx) throw new Error('Canvas desteklenmiyor. Güncel bir tarayıcı ile tekrar dene.');
    this.ctx = ctx; this.layerCtx = layerCtx; this.bloomCtx = bloomCtx;
    const forced = Number(new URLSearchParams(location.search).get('quality'));
    this.locked = [0, 1, 2].includes(forced) && new URLSearchParams(location.search).has('quality');
    this.quality = this.locked ? forced : 2;
    this.observer = new ResizeObserver(this.resize);
    this.observer.observe(canvas);
    this.resize();
    this.raf = requestAnimationFrame(this.loop);
  }

  private resize = (): void => {
    this.width = Math.max(1, this.canvas.clientWidth);
    this.height = Math.max(1, this.canvas.clientHeight);
    const cap = this.quality >= 2 ? VISUAL_CONFIG.maxPixelRatio : this.quality === 1 ? 1.5 : 1;
    this.ratio = Math.min(devicePixelRatio || 1, cap);
    const W = Math.round(this.width * this.ratio), H = Math.round(this.height * this.ratio);
    this.canvas.width = W; this.canvas.height = H;
    this.layer.width = W; this.layer.height = H;
    this.bloom.width = Math.max(1, Math.round(W / 4)); this.bloom.height = Math.max(1, Math.round(H / 4));
  };

  private loop = (now: number): void => {
    const dt = this.last < 0 ? 0 : (now - this.last) / 1000;
    this.last = now;
    const reduced = this.motion.matches;
    this.scene.reducedMotion = reduced;
    this.controller.setReducedMotion(reduced);
    const state = this.controller.frame(now);
    this.state = state;
    this.scene.update(state, dt);
    const i = overlay.insets;
    this.scene.place({ left: i.left, top: i.top, width: Math.max(80, this.width - i.left - i.right), height: Math.max(80, this.height - i.top - i.bottom) }, dt);
    this.render(this.ctx, this.layerCtx, this.bloomCtx, this.width, this.height, this.ratio, state, false, false);
    updateOverlay(state);
    this.adapt(dt);
    this.raf = requestAnimationFrame(this.loop);
  };

  private adapt(dt: number): void {
    if (this.locked || dt <= 0) return;
    this.slow = dt > 0.034 ? this.slow + dt : Math.max(0, this.slow - dt * 0.5);
    if (this.slow > 2.5 && this.quality > 0) { this.quality--; this.slow = 0; this.resize(); }
  }

  private render(target: CanvasRenderingContext2D, layer: CanvasRenderingContext2D, bloom: CanvasRenderingContext2D,
    width: number, height: number, ratio: number, state: FrameState, transparent: boolean, exporting: boolean): void {
    const L = layer.canvas, B = bloom.canvas;
    layer.setTransform(1, 0, 0, 1, 0, 0);
    layer.globalCompositeOperation = 'source-over';
    layer.globalAlpha = 1;
    layer.clearRect(0, 0, L.width, L.height);
    const layout = exporting ? this.scene.exportLayout(width, height) : undefined;
    this.scene.drawEntity(layer, ratio, state, exporting ? 2 : this.quality, layout);
    layer.setTransform(1, 0, 0, 1, 0, 0);
    layer.globalAlpha = 1;
    layer.globalCompositeOperation = 'source-over';
    target.setTransform(1, 0, 0, 1, 0, 0);
    if (transparent) target.clearRect(0, 0, target.canvas.width, target.canvas.height);
    else this.scene.drawBackground(target, width, height, ratio, state, layout);
    target.setTransform(1, 0, 0, 1, 0, 0);
    target.globalAlpha = 1;
    target.globalCompositeOperation = 'source-over';
    target.drawImage(L, 0, 0);
    if (this.quality > 0 || exporting) {
      bloom.setTransform(1, 0, 0, 1, 0, 0);
      bloom.globalCompositeOperation = 'source-over';
      bloom.globalAlpha = 1;
      bloom.clearRect(0, 0, B.width, B.height);
      bloom.filter = 'blur(3px)';
      bloom.drawImage(L, 0, 0, B.width, B.height);
      bloom.filter = 'none';
      target.globalCompositeOperation = 'lighter';
      target.globalAlpha = 0.75;
      target.drawImage(B, 0, 0, target.canvas.width, target.canvas.height);
      target.globalAlpha = 1;
      target.globalCompositeOperation = 'source-over';
    }
    if (!transparent) this.scene.drawVignette(target, width, height, ratio);
  }

  /** Renders the current artwork without any interface at twice the CSS size. */
  exportPng(transparent = false): Promise<Blob | null> {
    const state = this.state;
    if (!state) return Promise.resolve(null);
    const scale = Math.min(2, 4096 / Math.max(this.width, this.height));
    const W = Math.round(this.width * scale), H = Math.round(this.height * scale);
    const make = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
    const out = make(W, H), layer = make(W, H), bloom = make(Math.round(W / 4), Math.round(H / 4));
    const ctx = out.getContext('2d'), lctx = layer.getContext('2d'), bctx = bloom.getContext('2d');
    if (!ctx || !lctx || !bctx) return Promise.resolve(null);
    this.render(ctx, lctx, bctx, this.width, this.height, scale, state, transparent, true);
    return new Promise(resolve => out.toBlob(resolve, 'image/png'));
  }

  destroy(): void {
    cancelAnimationFrame(this.raf);
    this.observer.disconnect();
  }
}
