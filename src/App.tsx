import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AnalysisPanel } from './components/AnalysisPanel';
import { ControlPanel, type Actions } from './components/ControlPanel';
import { EntityPlacard } from './components/EntityPlacard';
import { ExperienceCanvas } from './components/ExperienceCanvas';
import { StageCaption } from './components/StageCaption';
import { StatusIndicator } from './components/StatusIndicator';
import { ARCHETYPES, asciiLabel } from './entity/archetypes';
import { ExperienceController } from './experience/ExperienceController';
import type { CanvasRenderer } from './visual/CanvasRenderer';
import { overlay } from './visual/overlay';

export default function App() {
  const [controller] = useState(() => new ExperienceController());
  const snap = useSyncExternalStore(controller.subscribe, controller.getSnapshot);
  const renderer = useRef<CanvasRenderer | null>(null);
  const root = useRef<HTMLElement>(null);
  const [error, setError] = useState('');
  const [fullscreen, setFullscreen] = useState(false);

  useEffect(() => () => controller.dispose(), [controller]);
  useEffect(() => {
    overlay.root = root.current;
    const onFull = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onFull);
    return () => { overlay.root = null; document.removeEventListener('fullscreenchange', onFull); };
  }, []);
  useEffect(() => {
    const measure = () => {
      const w = innerWidth, h = innerHeight, mobile = w < 760;
      const placard = document.querySelector('.placard, .analysis, .caption, .hero') as HTMLElement | null;
      const controls = document.querySelector('.controls') as HTMLElement | null;
      const bottom = controls ? h - controls.getBoundingClientRect().top + 8 : 90;
      let left = 0, top = 64, extraBottom = 0;
      if (placard && !mobile) left = Math.min(w * 0.4, placard.getBoundingClientRect().right + 16);
      if (placard && mobile) extraBottom = placard.getBoundingClientRect().height + 8;
      if (mobile) top = 56;
      overlay.insets = { left, right: mobile ? 0 : Math.min(left * 0.25, 60), top, bottom: bottom + extraBottom };
    };
    measure();
    const observer = new ResizeObserver(measure);
    document.querySelectorAll('.overlay-ui > *').forEach(element => observer.observe(element));
    addEventListener('resize', measure);
    return () => { observer.disconnect(); removeEventListener('resize', measure); };
  });

  const onReady = useCallback((r: CanvasRenderer | null) => { renderer.current = r; }, []);
  const onError = useCallback((message: string) => setError(message), []);

  const actions: Actions = {
    voice: () => controller.startVoice(),
    demo: () => controller.startDemo(),
    showcase: () => controller.startShowcase(),
    interact: () => controller.interact(),
    stopMic: () => controller.stopMicrophone(),
    stop: () => controller.stop(),
    recalibrate: () => controller.recalibrate(),
    sensitivity: value => controller.setSensitivity(value),
    fullscreen: () => {
      if (document.fullscreenElement) void document.exitFullscreen();
      else void document.documentElement.requestFullscreen?.().catch(() => setError('Tam ekran bu tarayıcıda açılamadı.'));
    },
    png: transparent => {
      const r = renderer.current, id = snap.identity;
      if (!r) return;
      void r.exportPng(transparent).then(blob => {
        if (!blob) { setError('Görsel oluşturulamadı.'); return; }
        const url = URL.createObjectURL(blob), link = document.createElement('a');
        const name = id ? `${id.name}-${asciiLabel(ARCHETYPES[id.archetype].label)}` : 'varlik';
        link.href = url;
        link.download = `ECHO-${name}${transparent ? '-seffaf' : ''}.png`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
      });
    },
  };

  const discovery = snap.stage === 'seed' && snap.source === 'idle' && !snap.pendingAnalysis && snap.mic !== 'permission' && snap.mic !== 'calibrating';
  const emerging = snap.stage === 'emerging' && !snap.revealed && snap.source !== 'showcase';

  return (
    <main ref={root} className="app">
      <ExperienceCanvas controller={controller} onReady={onReady} onError={onError} />
      <header className="brand"><span className="logo">ECHO</span><span className="tagline">Turn sound into something you can see.</span></header>
      <StatusIndicator snap={snap} />
      <div className="overlay-ui">
        {discovery && (
          <section className="hero">
            <h1>Sesin nasıl bir varlığa dönüşürdü?</h1>
            <p>Konuş ve kendi dijital varlığını keşfet.</p>
            {snap.mic === 'error' && <p className="error" role="alert">{snap.micMessage}</p>}
            <p className="privacy">Ses kaydedilmez, hiçbir yere gönderilmez. Tüm analiz tarayıcında yapılır.</p>
          </section>
        )}
        <AnalysisPanel snap={snap} />
        {emerging && <section className="caption"><h2>Varlığın doğuyor…</h2></section>}
        {snap.source !== 'showcase' && snap.demoChapter < 0 && <EntityPlacard snap={snap} />}
        {(snap.source === 'demo' || snap.source === 'showcase' || snap.demoChapter >= 0) && <StageCaption snap={snap} />}
        {snap.source === 'demo' || snap.demoFinished ? <EntityPlacardCompact snap={snap} /> : null}
        <ControlPanel snap={snap} actions={actions} fullscreen={fullscreen} />
      </div>
      {error && <p className="toast" role="alert" onClick={() => setError('')}>{error}</p>}
    </main>
  );
}

function EntityPlacardCompact({ snap }: { snap: Parameters<typeof EntityPlacard>[0]['snap'] }) {
  const id = snap.identity;
  if (!id || !snap.revealed) return null;
  return <p className="compact">{id.name} · {ARCHETYPES[id.archetype].label} · {id.variantName}</p>;
}
