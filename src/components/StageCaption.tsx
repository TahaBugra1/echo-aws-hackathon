import { ARCHETYPES, FORM_LABELS } from '../entity/archetypes';
import { DEMO_CHAPTERS, DEMO_DURATION } from '../demo/demoScript';
import { SHOWCASE } from '../demo/showcase';
import type { UiSnapshot } from '../types';

export function StageCaption({ snap }: { snap: UiSnapshot }) {
  if (snap.source === 'showcase' && snap.showcaseIndex >= 0) {
    const id = snap.identity;
    return (
      <section className="caption">
        <p className="eyebrow">Beş arketip · {snap.showcaseIndex + 1} / {SHOWCASE.length}</p>
        <h2>{id ? `${ARCHETYPES[id.archetype].label} — ${FORM_LABELS[id.form]}` : 'Analiz ediliyor'}</h2>
      </section>
    );
  }
  if (snap.demoChapter < 0) return null;
  const chapter = DEMO_CHAPTERS[snap.demoChapter];
  return (
    <section className="caption">
      <p className="eyebrow">Örnek dönüşüm · {snap.demoFinished ? 'Tamamlandı' : `${snap.demoSecond} / ${DEMO_DURATION} sn`}</p>
      <h2>{chapter.title}</h2>
      <p>{chapter.detail}</p>
      <div className="progress"><span style={{ width: `${Math.min(100, (snap.demoSecond / DEMO_DURATION) * 100)}%` }} /></div>
    </section>
  );
}
