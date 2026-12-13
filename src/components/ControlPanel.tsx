import type { UiSnapshot } from '../types';

export interface Actions {
  voice: () => void; demo: () => void; showcase: () => void; interact: () => void; stopMic: () => void;
  stop: () => void; png: (transparent: boolean) => void; fullscreen: () => void; recalibrate: () => void;
  sensitivity: (value: number) => void;
}

export function ControlPanel({ snap, actions, fullscreen }: { snap: UiSnapshot; actions: Actions; fullscreen: boolean }) {
  const micOn = snap.mic === 'live' || snap.mic === 'calibrating' || snap.mic === 'permission';
  const synthetic = snap.source === 'demo' || snap.source === 'showcase';
  const hasEntity = !!snap.identity && snap.revealed;
  const busy = snap.stage === 'analyzing' || snap.pendingAnalysis || snap.stage === 'emerging';
  return (
    <nav className="controls" aria-label="Deneyim kontrolleri">
      <div className="control-row">
        {!hasEntity && !synthetic && !busy && !micOn && <>
          <button className="primary" onClick={actions.voice}>{snap.mic === 'error' ? 'Mikrofonu Başlat' : 'Sesimle Başla'}</button>
          <button onClick={actions.demo}>Örnek Dönüşümü İzle</button>
          <button className="ghost" onClick={actions.showcase}>Beş Arketipi Gör</button>
        </>}
        {(busy || synthetic) && <button onClick={actions.stop}>Durdur</button>}
        {hasEntity && !synthetic && <>
          {snap.source === 'microphone' && micOn
            ? <button onClick={actions.stopMic}>Mikrofonu Durdur</button>
            : <button className="primary" onClick={actions.interact}>Varlığımla Etkileşime Geç</button>}
          <button onClick={actions.voice}>Yeni Varlık Oluştur</button>
          {snap.demoFinished && <button onClick={actions.demo}>Tekrar Oynat</button>}
        </>}
        {hasEntity && <>
          <button className="ghost" onClick={() => actions.png(false)}>PNG Olarak İndir</button>
          <button className="ghost small" onClick={() => actions.png(true)} title="Arka planı olmadan">Şeffaf PNG</button>
        </>}
        <button className="ghost" onClick={actions.fullscreen}>{fullscreen ? 'Tam Ekrandan Çık' : 'Tam Ekran'}</button>
      </div>
      {snap.source === 'microphone' && snap.mic === 'live' && (
        <div className="control-row live-row">
          <label>Hassasiyet
            <input type="range" min={0.5} max={5} step={0.1} value={snap.sensitivity}
              onChange={event => actions.sensitivity(Number(event.target.value))} />
          </label>
          <button className="ghost small" onClick={actions.recalibrate}>Yeniden Kalibre Et</button>
        </div>
      )}
    </nav>
  );
}
