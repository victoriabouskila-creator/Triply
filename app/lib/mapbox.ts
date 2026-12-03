// Token PUBLIC Mapbox (pk.) : fait pour être dans le code côté navigateur.
// Le token par défaut n'a pas de restriction d'URL ; pour le site publié, préférer un token restreint à l'adresse du site.
export const MAPBOX_TOKEN =
  'pk.eyJ1IjoidmljdG9yaWFib3Vza2lsYS1jcmVhdG9yIiwiYSI6ImNteDRwdHE2YTA1cHcyeXNnenV0bXVlamwifQ.zPAEVSVroO__sgjSsRq8cw';

export interface GeoResult { lat: number; lng: number; name: string }

// Géocodage direct (texte -> coordonnées). Renvoie null si rien n'est trouvé : on ne devine jamais.
export async function geocode(query: string, country?: string, opts: { countryCode?: string | null; near?: { lat: number; lng: number } | null } = {}): Promise<GeoResult | null> {
  const q = query.trim();
  if (!q) return null;
  const text = country ? `${q}, ${country}` : q;
  const params = new URLSearchParams({ access_token: MAPBOX_TOKEN, limit: '1', language: 'fr' });
  if (opts.countryCode) params.set('country', opts.countryCode.toLowerCase());
  if (opts.near) params.set('proximity', `${opts.near.lng},${opts.near.lat}`);
  const url = `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(text)}.json?${params}`;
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

// Part des mots significatifs du nom cherché retrouvés dans le nom trouvé (0 à 1).
function nameScore(wanted: string, found: string) {
  const w = [...words(wanted)];
  if (!w.length) return 0;
  const f = words(found);
  return w.filter((x) => f.has(x)).length / w.length;
}
const km = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) =>
  Math.hypot((a.lat - b.lat) * 111, (a.lng - b.lng) * 111 * Math.cos((b.lat * Math.PI) / 180));

// Search Box API de Mapbox (point « forward », facturé à la requête : 50 000 gratuites par mois,
// tarif de lancement vérifié le 03/12/2026). Bien plus de restaurants, cafés et boutiques que le géocodage classique.
type SbFeature = { properties: { name: string; full_address?: string; place_formatted?: string; coordinates: { latitude: number; longitude: number } } };
async function searchBox(text: string, wanted: string, opts: { near?: { lat: number; lng: number } | null; countryCode?: string | null }): Promise<FoundPlace | null> {
  const params = new URLSearchParams({ q: text.slice(0, 200), access_token: MAPBOX_TOKEN, limit: '5', language: 'fr', types: 'poi' });
  if (opts.near) params.set('proximity', `${opts.near.lng},${opts.near.lat}`);
  if (opts.countryCode) params.set('country', opts.countryCode.toLowerCase());
  try {
    const res = await fetch(`https://api.mapbox.com/search/searchbox/v1/forward?${params}`);
    if (!res.ok) return null;
    const json = (await res.json()) as { features?: SbFeature[] };
    let best: { f: SbFeature; score: number } | null = null;
    for (const f of json.features ?? []) {
      const c = f.properties.coordinates;
      if (opts.near && km({ lat: c.latitude, lng: c.longitude }, opts.near) > 60) continue; // homonyme ailleurs
      const score = nameScore(wanted, f.properties.name);
      if (score >= 0.5 && (!best || score > best.score)) best = { f, score };
    }
    if (!best) return null;
    const p = best.f.properties;
    return {
      lat: p.coordinates.latitude, lng: p.coordinates.longitude, name: wanted,
      address: [p.name, p.full_address ?? p.place_formatted].filter(Boolean).join(', '),
    };
  } catch { return null; }
}

// Localise un lieu précis autour d'une étape du voyage. Jamais une ville ou une rue entière « au hasard » :
// 1. Search Box : le lieu doit porter le même nom (au moins la moitié des mots significatifs) ;
// 2. sinon, adresse avec numéro : on accepte le numéro de rue trouvé ;
// 3. sinon, géocodage classique par nom.
// Rien de sûr : null, et l'activité reste « sans adresse ».
export async function findPlace(
  place: { name: string; address?: string | null },
  opts: { near?: { lat: number; lng: number } | null; countryCode?: string | null; city?: string | null } = {},
): Promise<FoundPlace | null> {
  const name = place.name.trim();
  const address = (place.address ?? '').trim();
  if (name) {
    const sb = (await searchBox(name, name, opts)) ?? (opts.city ? await searchBox(`${name}, ${opts.city}`, name, opts) : null);
    if (sb) return sb;
  }
  if (address && /\d/.test(address)) {
    const f = await search(address, 'address', opts);
    if (f && f.address) return { lng: f.center[0], lat: f.center[1], name: name || f.text, address: f.place_name };
  }
  for (const text of [name, opts.city ? `${name}, ${opts.city}` : null].filter((x): x is string => !!x)) {
    const f = await search(text, 'poi', opts);
    if (f && nameScore(name, f.text) >= 0.5) return { lng: f.center[0], lat: f.center[1], name, address: f.place_name };
  }
  return null;
}
