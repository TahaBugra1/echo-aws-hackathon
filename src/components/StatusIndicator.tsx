import type { UiSnapshot } from '../types';

export function StatusIndicator({ snap }: { snap: UiSnapshot }) {
  let text = '', tone = 'idle';
  if (snap.source === 'microphone' || snap.mic !== 'off') {
    if (snap.mic === 'permission') { text = 'Mikrofon izni bekleniyor'; tone = 'wait'; }
    else if (snap.mic === 'calibrating') { text = 'Ortam sesi ölçülüyor'; tone = 'wait'; }
    else if (snap.mic === 'live') { text = snap.hearing ? 'Mikrofon açık · Duyuyorum' : 'Mikrofon açık'; tone = 'live'; }
    else if (snap.mic === 'error') { text = 'Mikrofon kullanılamıyor'; tone = 'error'; }
  } else if (snap.source === 'demo') { text = 'Örnek dönüşüm oynatılıyor'; tone = 'demo'; }
  else if (snap.source === 'showcase') { text = 'Beş arketip turu'; tone = 'demo'; }
  if (!text) return null;
  return <p className={`status status-${tone}`} role="status"><span className="status-dot" aria-hidden="true" />{text}</p>;
}
