import type { FrameState } from '../types';

/**
 * Bridges the animation loop to a few DOM elements without React renders:
 * CSS variables for live meters, a small waveform canvas and the screen
 * area kept free for the entity.
 */
export const overlay = {
  root: null as HTMLElement | null,
  wave: null as HTMLCanvasElement | null,
  insets: { left: 0, right: 0, top: 0, bottom: 0 },
};

let lastLevel = -1;

export function updateOverlay(state: FrameState): void {
  const root = overlay.root, f = state.features;
  if (root && Math.abs(f.level - lastLevel) + f.transient > 0.004) {
    lastLevel = f.level;
    root.style.setProperty('--level', f.level.toFixed(3));
    root.style.setProperty('--low', f.low.toFixed(3));
    root.style.setProperty('--mid', f.mid.toFixed(3));
    root.style.setProperty('--high', f.high.toFixed(3));
  }
  const canvas = overlay.wave;
  if (!canvas) return;
  const width = canvas.clientWidth, height = canvas.clientHeight;
  if (!width || !height) return;
  const ratio = Math.min(2, devicePixelRatio || 1);
  if (canvas.width !== Math.round(width * ratio)) { canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio); }
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, width, height);
  const wave = state.waveform, n = wave.length, mid = height / 2;
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * width, y = mid - Math.max(-1, Math.min(1, wave[i] * 2.4)) * mid * 0.9;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.strokeStyle = 'rgba(160, 230, 255, 0.9)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
}
