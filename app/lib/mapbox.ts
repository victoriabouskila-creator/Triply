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

const norm = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const words = (t: string) => new Set(norm(t).split(/[^a-z0-9]+/).filter((w) => w.length >= 4));
function sameName(a: string, b: string) {
  const wb = words(b);
  return [...words(a)].some((w) => wb.has(w));
}

type Feature = { center: [number, number]; place_name: string; text: string; relevance: number; place_type: string[]; address?: string };

async function search(text: string, types: string, opts: { near?: { lat: number; lng: number } | null; countryCode?: string | null }): Promise<Feature | null> {
  const params = new URLSearchParams({ access_token: MAPBOX_TOKEN, limit: '1', language: 'fr', types });
  if (opts.near) params.set('proximity', `${opts.near.lng},${opts.near.lat}`);
  if (opts.countryCode) params.set('country', opts.countryCode.toLowerCase());
  try {
    const res = await fetch(`https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(text)}.json?${params}`);
    if (!res.ok) return null;
    const json = (await res.json()) as { features?: Feature[] };
    const f = json.features?.[0];
    if (!f || f.relevance < 0.75) return null;
    // Trop loin de l'étape (plus de 60 km) : sûrement un homonyme.
    if (opts.near) {
      const dLat = (f.center[1] - opts.near.lat) * 111;
      const dLng = (f.center[0] - opts.near.lng) * 111 * Math.cos((opts.near.lat * Math.PI) / 180);
      if (Math.hypot(dLat, dLng) > 60) return null;
    }
    return f;
  } catch { return null; }
}

// Localise un lieu précis autour d'une étape du voyage. Jamais une ville ou une rue entière « au hasard » :
// - adresse avec numéro : on accepte le numéro de rue trouvé ;
// - sinon, nom du lieu : le résultat doit porter le même nom (au moins un mot significatif en commun).
// Rien de sûr : null, et l'activité reste « sans adresse ».
export async function findPlace(
  place: { name: string; address?: string | null },
  opts: { near?: { lat: number; lng: number } | null; countryCode?: string | null; city?: string | null } = {},
): Promise<FoundPlace | null> {
  const name = place.name.trim();
  const address = (place.address ?? '').trim();
  if (address && /\d/.test(address)) {
    const f = await search(address, 'address', opts);
    if (f && f.address) return { lng: f.center[0], lat: f.center[1], name: name || f.text, address: f.place_name };
  }
  for (const text of [name, opts.city ? `${name}, ${opts.city}` : null].filter((x): x is string => !!x)) {
    const f = await search(text, 'poi', opts);
    if (f && sameName(f.text, name)) return { lng: f.center[0], lat: f.center[1], name, address: f.place_name };
  }
  return null;
}
