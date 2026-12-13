import { ARCHETYPES, FORM_LABELS } from '../entity/archetypes';
import { EVOLUTION_STAGES } from '../entity/evolution';
import type { UiSnapshot } from '../types';

export function EntityPlacard({ snap }: { snap: UiSnapshot }) {
  const id = snap.identity;
  if (!id || !snap.revealed) return null;
  const info = ARCHETYPES[id.archetype];
  return (
    <aside className="placard" style={{ ['--accent' as string]: info.accent }}>
      <p className="eyebrow">Varlığın · #{id.id}</p>
      <h2>{id.name}</h2>
      <p className="archetype">{info.label}</p>
      <p className="form">{FORM_LABELS[id.form]} · {id.variantName}</p>
      <p className="essence">{info.essence}</p>
      <p className="signature">Ses imzası: {id.signature.join(' · ')}</p>
      <ol className="evolution" aria-label="Evrim">
        {EVOLUTION_STAGES.map((label, i) => <li key={label} className={i <= snap.evolutionStage ? 'on' : ''}>{label}</li>)}
      </ol>
      <p className="note">Arketip ve form, sesin ölçülebilir özelliklerinin (tını, ritim, enerji, ses perdesi) sanatsal yorumudur; kişilik ya da cinsiyet tespiti değildir.</p>
    </aside>
  );
}
