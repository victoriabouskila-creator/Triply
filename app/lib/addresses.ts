import type { ComponentProps } from 'react';
import type Ionicons from '@expo/vector-icons/Ionicons';

// Adresses d'un voyage raconté : hôtel, restaurant, activité… notées par le voyageur.

type Icon = ComponentProps<typeof Ionicons>['name'];
export type Category = 'hotel' | 'restaurant' | 'cafe' | 'bar' | 'activity' | 'visit' | 'nature' | 'beach' | 'shopping' | 'transport' | 'other';
export type Slot = 'morning' | 'lunch' | 'afternoon' | 'dinner' | 'evening';
export type Verdict = 'yes' | 'meh' | 'no';

export const CATEGORIES: { value: Category; label: string; icon: Icon; slot: Slot }[] = [
  { value: 'hotel', label: 'Hôtel / logement', icon: 'bed-outline', slot: 'evening' },
  { value: 'restaurant', label: 'Restaurant', icon: 'restaurant-outline', slot: 'dinner' },
  { value: 'cafe', label: 'Café / brunch', icon: 'cafe-outline', slot: 'morning' },
  { value: 'bar', label: 'Bar / sortie', icon: 'wine-outline', slot: 'evening' },
  { value: 'activity', label: 'Activité', icon: 'bicycle-outline', slot: 'afternoon' },
  { value: 'visit', label: 'Visite / musée', icon: 'business-outline', slot: 'morning' },
  { value: 'nature', label: 'Nature / balade', icon: 'leaf-outline', slot: 'afternoon' },
  { value: 'beach', label: 'Plage', icon: 'sunny-outline', slot: 'afternoon' },
  { value: 'shopping', label: 'Shopping', icon: 'bag-handle-outline', slot: 'afternoon' },
  { value: 'transport', label: 'Transport', icon: 'car-outline', slot: 'morning' },
  { value: 'other', label: 'Autre', icon: 'location-outline', slot: 'afternoon' },
];
export const categoryOf = (c: string | null | undefined) => CATEGORIES.find((x) => x.value === c) ?? null;

export const SLOT_LABEL: Record<Slot, string> = {
  morning: 'Matin', lunch: 'Midi', afternoon: 'Après-midi', dinner: 'Dîner', evening: 'Soir / nuit',
};

export const VERDICTS: { value: Verdict; label: string; short: string; emoji: string; color: string; bg: string }[] = [
  { value: 'yes', label: 'Je recommande', short: 'Recommandé', emoji: '👍', color: '#0B6B4F', bg: '#DDF3EA' },
  { value: 'meh', label: 'Bof, sans plus', short: 'Bof', emoji: '😐', color: '#7A5200', bg: '#FFF1CC' },
  { value: 'no', label: 'À éviter', short: 'À éviter', emoji: '👎', color: '#A12A1A', bg: '#FCE3DE' },
];
export const verdictOf = (v: string | null | undefined) => VERDICTS.find((x) => x.value === v) ?? null;

export type PriceUnit = 'total' | 'night' | 'person';
export const PRICE_UNITS: { value: PriceUnit; label: string }[] = [
  { value: 'total', label: 'Au total' }, { value: 'night', label: 'Par nuit' }, { value: 'person', label: 'Par personne' },
];
export function priceText(p: { amount: number; unit?: string | null } | null | undefined) {
  if (!p || !p.amount) return null;
  const eur = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(p.amount);
  return `${eur}${p.unit === 'night' ? ' / nuit' : p.unit === 'person' ? ' / personne' : ''}`;
}

/** Lien Google Maps vers le lieu exact (identifiant Google) ou, à défaut, une recherche par nom. */
export function mapsUrl(name: string, where: string | null, googleId?: string | null) {
  const q = encodeURIComponent([name, where].filter(Boolean).join(', '));
  return googleId ? `https://www.google.com/maps/search/?api=1&query=${q}&query_place_id=${encodeURIComponent(googleId)}`
    : `https://www.google.com/maps/search/?api=1&query=${q}`;
}

/** Liens partenaires utiles selon le type d'adresse (on n'y réserve pas : FriendTrip renvoie vers le site). */
export function partnerLinks(category: string | null | undefined, name: string, city: string | null): { label: string; url: string }[] {
  const q = encodeURIComponent([name, city].filter(Boolean).join(' '));
  if (category === 'hotel') return [{ label: 'Voir sur Booking.com', url: `https://www.booking.com/searchresults.html?ss=${q}` }];
  if (category === 'activity' || category === 'visit') return [{ label: 'Voir sur GetYourGuide', url: `https://www.getyourguide.fr/s/?q=${q}` }];
  return [];
}

/** Un lien saisi est accepté seulement s'il commence par http(s)://. */
export function cleanLink(v: string): string | null {
  const t = v.trim();
  if (!t) return null;
  const withProto = /^https?:\/\//i.test(t) ? t : `https://${t}`;
  try { const u = new URL(withProto); return u.hostname.includes('.') ? u.toString().slice(0, 500) : null; } catch { return null; }
}

/** Type d'adresse deviné à partir des catégories Google (hôtel, restaurant…). */
export function categoryFromTypes(types: string[] | null | undefined): Category | null {
  const t = new Set(types ?? []);
  const has = (...k: string[]) => k.some((x) => t.has(x));
  if (has('lodging', 'hotel', 'resort_hotel', 'hostel', 'bed_and_breakfast', 'guest_house', 'motel', 'campground')) return 'hotel';
  if (has('cafe', 'coffee_shop', 'bakery', 'tea_house', 'ice_cream_shop', 'dessert_shop')) return 'cafe';
  if (has('bar', 'pub', 'wine_bar', 'night_club', 'cocktail_bar')) return 'bar';
  if (has('restaurant', 'meal_takeaway', 'food', 'brunch_restaurant', 'pizza_restaurant')) return 'restaurant';
  if (has('beach')) return 'beach';
  if (has('park', 'national_park', 'hiking_area', 'natural_feature', 'garden', 'botanical_garden')) return 'nature';
  if (has('museum', 'art_gallery', 'church', 'place_of_worship', 'historical_landmark', 'monument', 'tourist_attraction', 'cultural_landmark')) return 'visit';
  if (has('shopping_mall', 'store', 'clothing_store', 'market', 'department_store', 'book_store')) return 'shopping';
  if (has('airport', 'train_station', 'bus_station', 'ferry_terminal', 'subway_station', 'car_rental')) return 'transport';
  if (has('amusement_park', 'zoo', 'aquarium', 'spa', 'water_park', 'tour_agency', 'gym', 'bowling_alley')) return 'activity';
  return null;
}
