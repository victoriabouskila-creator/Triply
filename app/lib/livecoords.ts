// Coordonnées « en direct ». Mapbox : les résultats de recherche (Search Box et géocodage temporaire)
// ne doivent pas être enregistrés dans notre base (conditions Mapbox). On les demande au moment
// d'afficher la carte et on les garde seulement en mémoire, le temps que l'application est ouverte.
// Ce qu'on enregistre : le nom et l'adresse en texte (saisis par l'utilisateur ou proposés par l'IA).

// Avec Google configuré : recherche Google d'abord (le lieu Google est enregistré par le serveur,
// avec sa position gardée 30 jours au plus). Sinon, Mapbox comme avant.
import { googleConfig, resolveGoogle } from './google';
import { findPlace, geocode, type FoundPlace } from './mapbox';

type LatLng = { lat: number; lng: number };
export type LivePlace = FoundPlace & { placeId?: string | null };
const cache = new Map<string, Promise<LivePlace | LatLng | null>>();

async function viaGoogle(item: Parameters<typeof resolveGoogle>[0]): Promise<LivePlace | null | undefined> {
  if (!(await googleConfig()).configured) return undefined; // undefined = passer à Mapbox
  const r = await resolveGoogle(item);
  if (r === null) return undefined;
  if (!r.found || r.lat == null || r.lng == null) return null;
  return { lat: r.lat, lng: r.lng, name: item.name, address: r.address ?? item.address ?? '', placeId: r.place_id ?? null };
}

/** Centre d'une étape (ville, code pays), ou une adresse libre près d'un point. */
export function liveCity(label: string, countryCode?: string | null, near?: LatLng | null): Promise<LatLng | null> {
  const key = `city|${label}|${countryCode ?? ''}|${near ? `${near.lat.toFixed(2)},${near.lng.toFixed(2)}` : ''}`.toLowerCase();
  if (!cache.has(key)) {
    cache.set(key, (async () => {
      const g = await viaGoogle({ name: label, cc: countryCode, near, kind: 'city' });
      if (g !== undefined) return g ? { lat: g.lat, lng: g.lng } : null;
      const m = await geocode(label, undefined, { countryCode, near });
      return m ? { lat: m.lat, lng: m.lng } : null;
    })());
  }
  return cache.get(key) as Promise<LatLng | null>;
}

/** Lieu précis autour d'une étape : nom (et adresse si connue). */
export function livePlace(
  place: { name: string; address?: string | null },
  opts: { near?: LatLng | null; countryCode?: string | null; city?: string | null },
): Promise<LivePlace | null> {
  const key = `place|${place.name}|${place.address ?? ''}|${opts.city ?? ''}|${opts.countryCode ?? ''}`.toLowerCase();
  if (!cache.has(key)) {
    cache.set(key, (async () => {
      const g = await viaGoogle({ name: place.name, address: place.address, city: opts.city, cc: opts.countryCode, near: opts.near });
      if (g !== undefined) return g;
      return findPlace(place, opts);
    })());
  }
  return cache.get(key) as Promise<LivePlace | null>;
}

/** Ouvre Plans / Google Maps sur une recherche texte (nom et adresse), sans coordonnées Mapbox. */
export function mapsSearchUrl(text: string, ios: boolean) {
  return ios ? `http://maps.apple.com/?q=${encodeURIComponent(text)}` : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(text)}`;
}
