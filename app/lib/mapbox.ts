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

export interface FoundPlace { lat: number; lng: number; name: string; address: string }

// Recherche d'un lieu précis (restaurant, musée, adresse) autour d'une étape du voyage.
// Seuls les lieux et adresses sont acceptés (jamais une ville entière), dans le pays de l'étape,
// avec un score de pertinence suffisant. Sinon : null, et l'activité reste « sans adresse ».
export async function findPlace(name: string, opts: { near?: { lat: number; lng: number } | null; countryCode?: string | null; city?: string | null } = {}): Promise<FoundPlace | null> {
  const q = name.trim();
  if (!q) return null;
  const attempts = [q, opts.city ? `${q}, ${opts.city}` : null].filter((x): x is string => !!x);
  for (const text of attempts) {
    const params = new URLSearchParams({ access_token: MAPBOX_TOKEN, limit: '1', language: 'fr', types: 'poi,address' });
    if (opts.near) params.set('proximity', `${opts.near.lng},${opts.near.lat}`);
    if (opts.countryCode) params.set('country', opts.countryCode.toLowerCase());
    try {
      const res = await fetch(`https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(text)}.json?${params}`);
      if (!res.ok) continue;
      const json = (await res.json()) as { features?: { center: [number, number]; place_name: string; text: string; relevance: number }[] };
      const f = json.features?.[0];
      if (!f || f.relevance < 0.7) continue;
      // Trop loin de l'étape (plus de 60 km) : sûrement un homonyme.
      if (opts.near) {
        const dLat = (f.center[1] - opts.near.lat) * 111;
        const dLng = (f.center[0] - opts.near.lng) * 111 * Math.cos((opts.near.lat * Math.PI) / 180);
        if (Math.hypot(dLat, dLng) > 60) continue;
      }
      return { lng: f.center[0], lat: f.center[1], name: f.text, address: f.place_name };
    } catch { /* essai suivant */ }
  }
  return null;
}
