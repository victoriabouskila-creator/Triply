// Token PUBLIC Mapbox (pk.) : fait pour être dans le code côté navigateur.
// Le token par défaut n'a pas de restriction d'URL ; pour le site publié, préférer un token restreint à l'adresse du site.
export const MAPBOX_TOKEN =
  'pk.eyJ1IjoidmljdG9yaWFib3Vza2lsYS1jcmVhdG9yIiwiYSI6ImNteDRwdHE2YTA1cHcyeXNnenV0bXVlamwifQ.zPAEVSVroO__sgjSsRq8cw';

export interface GeoResult { lat: number; lng: number; name: string }

// Géocodage direct (texte -> coordonnées). Renvoie null si rien n'est trouvé : on ne devine jamais.
export async function geocode(query: string, country?: string): Promise<GeoResult | null> {
  const q = query.trim();
  if (!q) return null;
  const text = country ? `${q}, ${country}` : q;
  const url =
    `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(text)}.json` +
    `?access_token=${MAPBOX_TOKEN}&limit=1&language=fr`;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const json = (await res.json()) as { features?: { center: [number, number]; place_name: string }[] };
    const f = json.features?.[0];
    if (!f) return null;
    return { lng: f.center[0], lat: f.center[1], name: f.place_name };
  } catch {
    return null;
  }
}
