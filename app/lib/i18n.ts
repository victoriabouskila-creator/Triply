// Textes de l'interface. Français d'abord ; ajouter une langue = ajouter un dictionnaire.
import type { Continent, Visibility } from './types';

const fr = {
  tabs: { home: 'Accueil', explore: 'Explorer', create: 'Créer', trips: 'Mes voyages', profile: 'Profil' },
  visibility: {
    public: 'Public',
    friends: 'Amis',
    private: 'Privé',
  } as Record<Visibility, string>,
  visibilityHint: {
    public: 'Visible par tous (ou seulement vos amis et abonnés si votre profil est privé).',
    friends: 'Visible uniquement par vos amis.',
    private: 'Visible uniquement par vous.',
  } as Record<Visibility, string>,
  continents: {
    europe: 'Europe',
    asia: 'Asie',
    africa: 'Afrique',
    north_america: 'Amérique du Nord',
    south_america: 'Amérique du Sud',
    oceania: 'Océanie',
    antarctica: 'Antarctique',
  } as Record<Continent, string>,
  phases: { upcoming: 'À venir', ongoing: 'En cours', past: 'Passés', draft: 'Brouillons' },
};

export const t = fr;

export function formatDateRange(start: string | null, end: string | null): string {
  if (!start && !end) return 'Dates à définir';
  const f = (s: string) =>
    new Date(s + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
  if (start && end) return `${f(start)} → ${f(end)}`;
  return f((start ?? end)!);
}
