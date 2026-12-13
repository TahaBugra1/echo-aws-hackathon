import { useEffect, useRef } from 'react';
import { overlay } from '../visual/overlay';
import type { UiSnapshot } from '../types';

export function AnalysisPanel({ snap }: { snap: UiSnapshot }) {
  const wave = useRef<HTMLCanvasElement>(null);
  const visible = snap.source === 'microphone' && (snap.mic === 'permission' || snap.mic === 'calibrating' || snap.stage === 'analyzing' || snap.pendingAnalysis);
  useEffect(() => {
    if (!visible) return;
    overlay.wave = wave.current;
    return () => { overlay.wave = null; };
  }, [visible]);
  if (!visible) return null;
  let title = 'Konuşmaya devam et', hint = 'Bir şiir oku, şarkı mırıldan ya da kendini anlat.';
  if (snap.mic === 'permission') { title = 'Mikrofon izni bekleniyor'; hint = 'Tarayıcının izin penceresinden mikrofona izin ver.'; }
  else if (snap.mic === 'calibrating') { title = 'Bir an sessiz kal'; hint = 'Ortam sesi ölçülüyor…'; }
  else if (!snap.hearing) hint = 'Seni duyamıyorum — biraz daha yüksek sesle konuş.';
  const percent = snap.mic === 'calibrating' ? snap.calibrationPercent : snap.analysisPercent;
  return (
    <section className="analysis" aria-live="polite">
      <h2>{title}</h2>
      <p>{hint}</p>
      <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}><span style={{ width: `${percent}%` }} /></div>
      {snap.stage === 'analyzing' && <p className="seconds">Ses analizi · {snap.analysisSeconds} / 8 sn</p>}
      <canvas ref={wave} className="wave" aria-hidden="true" />
      <div className="meters" aria-hidden="true">
        <span style={{ ['--v' as string]: 'var(--low)' }}>Derin</span>
        <span style={{ ['--v' as string]: 'var(--mid)' }}>Orta</span>
        <span style={{ ['--v' as string]: 'var(--high)' }}>Tiz</span>
      </div>
    </section>
  );
}
