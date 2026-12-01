// Calculs de prix partagés : prix indicatif d'un ami et prix réel du voyageur.
// Un prix saisi est un total pour le groupe de l'auteur ; on le ramène par personne, puis on l'applique au groupe du lecteur.

export type PriceUnit = 'night' | 'total';
export interface RecPrice { amount: number; unit: PriceUnit; group_size: number }

export function perPersonEur(p: RecPrice): number {
  return p.amount / Math.max(1, p.group_size);
}

// Nombre de nuits entre deux dates ISO (au moins 1).
export function nightsBetween(start: string | null | undefined, end: string | null | undefined): number {
  if (!start || !end) return 1;
  const days = Math.round((Date.parse(end) - Date.parse(start)) / 86400000);
  return Math.max(1, days);
}

// Estimation pour un groupe de `travelers` personnes sur `nights` nuits (nuits ignorées si le prix n'est pas par nuit).
export function estimateFor(p: RecPrice, travelers: number, nights: number): number {
  const pp = perPersonEur(p);
  return p.unit === 'night' ? pp * Math.max(1, travelers) * Math.max(1, nights) : pp * Math.max(1, travelers);
}

export function fmtEur(n: number): string {
  return `${Math.round(n).toLocaleString('fr-FR')} €`;
}
