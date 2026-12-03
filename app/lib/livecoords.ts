// Coordonnées « en direct » : les résultats de recherche Mapbox (Search Box et géocodage temporaire)
// ne doivent pas être enregistrés dans notre base (conditions Mapbox). On les demande au moment
// d'afficher la carte et on les garde seulement en mémoire, le temps que l'application est ouverte.
// Ce qu'on enregistre : le nom et l'adresse en texte (saisis par l'utilisateur ou proposés par l'IA).

import { findPlace, geocode, type FoundPlace } from './mapbox';

type LatLng = { lat: number; lng: number };
const cache = new Map<string, Promise<FoundPlace | LatLng | null>>();

/** Centre d'une étape (ville, code pays), ou une adresse libre près d'un point. */
export function liveCity(label: string, countryCode?: string | null, near?: LatLng | null): Promise<LatLng | null> {
  const key = `city|${label}|${countryCode ?? ''}|${near ? `${near.lat.toFixed(2)},${near.lng.toFixed(2)}` : ''}`.toLowerCase();
  if (!cache.has(key)) cache.set(key, geocode(label, undefined, { countryCode, near }).then((g) => (g ? { lat: g.lat, lng: g.lng } : null)));
  return cache.get(key) as Promise<LatLng | null>;
}

/** Lieu précis autour d'une étape : nom (et adresse si connue). */
export function livePlace(
  place: { name: string; address?: string | null },
  opts: { near?: LatLng | null; countryCode?: string | null; city?: string | null },
): Promise<FoundPlace | null> {
  const key = `place|${place.name}|${place.address ?? ''}|${opts.city ?? ''}|${opts.countryCode ?? ''}`.toLowerCase();
  if (!cache.has(key)) cache.set(key, findPlace(place, opts));
  return cache.get(key) as Promise<FoundPlace | null>;
}

/** Ouvre Plans / Google Maps sur une recherche texte (nom et adresse), sans coordonnées Mapbox. */
export function mapsSearchUrl(text: string, ios: boolean) {
  return ios ? `http://maps.apple.com/?q=${encodeURIComponent(text)}` : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(text)}`;
}
