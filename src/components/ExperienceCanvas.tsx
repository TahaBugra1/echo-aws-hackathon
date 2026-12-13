import { useEffect, useRef } from 'react';
import type { ExperienceController } from '../experience/ExperienceController';
import { CanvasRenderer } from '../visual/CanvasRenderer';

interface Props { controller: ExperienceController; onReady: (renderer: CanvasRenderer | null) => void; onError: (message: string) => void }

export function ExperienceCanvas({ controller, onReady, onError }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let renderer: CanvasRenderer | null = null;
    try { if (canvas.current) renderer = new CanvasRenderer(canvas.current, controller); }
    catch (error) { onError(error instanceof Error ? error.message : 'Görsel sahne başlatılamadı.'); }
    onReady(renderer);
    return () => { renderer?.destroy(); onReady(null); };
  }, [controller, onReady, onError]);
  return <canvas ref={canvas} className="experience-canvas" role="img"
    aria-label="Sesten doğan, ışıktan bir beden, saç ve uzantılara sahip dijital varlık" />;
}
