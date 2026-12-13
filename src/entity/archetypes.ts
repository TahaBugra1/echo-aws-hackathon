import type { ArchetypeId, FigureForm } from '../types';

export interface ArchetypeInfo {
  id: ArchetypeId;
  label: string;
  essence: string;
  accent: string;
}

export const ARCHETYPES: Record<ArchetypeId, ArchetypeInfo> = {
  kozmik: { id: 'kozmik', label: 'Kozmik', accent: '#c7a8ff',
    essence: 'Parlak bir çekirdekten açılan saydam taç yaprakları ve yıldız tozu. Geniş ve görkemli.' },
  gelgit: { id: 'gelgit', label: 'Gelgit', accent: '#62e6f2',
    essence: 'Su gibi akan saydam zarlar ve uzun dokunaçlar. Sakin, dalgalı bir hareket.' },
  firtina: { id: 'firtina', label: 'Fırtına', accent: '#b56dff',
    essence: 'Çevresinde dönen düzensiz sarmallar ve şimşekler. Güçlü, türbülanslı bir enerji.' },
  yanki: { id: 'yanki', label: 'Yankı', accent: '#93a6ff',
    essence: 'Bedenini saran rezonans halkaları ve dalga izleri. Ritimle genişler, daralır.' },
  kivilcim: { id: 'kivilcim', label: 'Kıvılcım', accent: '#ffad5c',
    essence: 'Alevden saçlar, keskin ışık dilleri ve uçuşan közler. Hızlı ve enerjik.' },
};

export const ARCHETYPE_ORDER: readonly ArchetypeId[] = ['kozmik', 'gelgit', 'firtina', 'yanki', 'kivilcim'];

export const FORM_LABELS: Record<FigureForm, string> = {
  feminine: 'Feminen form',
  masculine: 'Maskülen form',
  androgynous: 'Androjen form',
};

/** Alternative styles inside each form; the renderer maps each name to hair, accessories and gaze. */
export const FORM_VARIANTS: Record<FigureForm, readonly string[]> = {
  feminine: ['Akış', 'Taç', 'Rüzgâr'],
  masculine: ['Yele', 'Diken', 'Hale'],
  androgynous: ['Ay Sırtı', 'Süzülen'],
};

export function asciiLabel(text: string): string {
  const map: Record<string, string> = { ı: 'i', İ: 'I', ş: 's', Ş: 'S', ğ: 'g', Ğ: 'G', ü: 'u', Ü: 'U', ö: 'o', Ö: 'O', ç: 'c', Ç: 'C', â: 'a' };
  return text.replace(/[ıİşŞğĞüÜöÖçÇâ]/g, c => map[c] ?? c).replace(/[^A-Za-z0-9-]+/g, '-');
}
