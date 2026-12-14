// Créer un voyage à partir des photos : on lit la date et le lieu de chaque photo (données « EXIF »),
// on range les photos par jour, on regroupe celles prises au même endroit, puis Google retrouve le lieu
// (restaurant, musée, plage…) autour de chaque groupe. La personne relit tout avant l'enregistrement.
import exifr from 'exifr';
import { Platform } from 'react-native';
import type { Category, Slot } from './addresses';
import type { Found } from './narrate';
import { supabase } from './supabase';

export const MAX_PHOTOS = 150;
const MAX_GROUPS = 40;
const SAME_PLACE_M = 150;       // deux photos à moins de 150 m : même endroit
const NEW_VISIT_GAP_H = 3;      // au même endroit mais 3 h plus tard : nouvelle visite

export interface PhotoInfo { uri: string; when: string | null; lat: number | null; lng: number | null }
interface Group { day: string; first: string; last: string; lat: number; lng: number; photos: PhotoInfo[] }
interface Candidate { place_id: string | null; google_id: string; name: string; types: string[]; address: string | null; city: string | null; cc: string | null; lat: number; lng: number }

export interface PhotoTrip {
  start: string; end: string;
  stops: { city: string; cc: string | null; days: number }[];
  items: Found[];
  stats: { total: number; dated: number; located: number; groups: number; unnamed: number; limited: boolean };
}

/**
 * Ouvre la galerie (plusieurs photos). Sur le web, les fichiers d'origine sont gardés pour lire leurs données.
 * iPhone : le champ reste dans la page (invisible mais pas « caché »), sinon Safari peut ne pas renvoyer les photos
 * choisies ; on écoute « change » et « input », et « cancel » quand la fenêtre est fermée sans choix.
 */
let picker: HTMLInputElement | null = null;
export function pickPhotoFiles(onWaiting?: () => void): Promise<File[]> {
  return new Promise((resolve) => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') { resolve([]); return; }
    if (!picker) {
      picker = document.createElement('input');
      picker.type = 'file'; picker.accept = 'image/*'; picker.multiple = true;
      picker.setAttribute('aria-hidden', 'true');
      Object.assign(picker.style, { position: 'fixed', top: '0', left: '0', width: '1px', height: '1px', opacity: '0', pointerEvents: 'none' });
      document.body.appendChild(picker);
    }
    const input = picker;
    input.value = '';
    let done = false;
    const finish = (files: File[]) => {
      if (done) return; done = true;
      input.removeEventListener('change', onChange); input.removeEventListener('input', onChange); input.removeEventListener('cancel', onCancel);
      resolve(files.slice(0, MAX_PHOTOS));
    };
    const onChange = () => finish(Array.from(input.files ?? []));
    const onCancel = () => finish([]);
    input.addEventListener('change', onChange);
    input.addEventListener('input', onChange);
    input.addEventListener('cancel', onCancel);
    input.click();
    onWaiting?.();
  });
}

/** « 2024:10:05 14:32:10 » → « 2024-10-05T14:32 » (heure locale de la photo, sans conversion). */
function exifDate(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const m = v.match(/^(\d{4})[:-](\d{2})[:-](\d{2})[ T](\d{2}):(\d{2})/);
  return m ? `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}` : null;
}

export async function readPhotos(files: File[], onProgress?: (n: number) => void): Promise<PhotoInfo[]> {
  const out: PhotoInfo[] = [];
  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    let when: string | null = null; let lat: number | null = null; let lng: number | null = null;
    try {
      const meta = await exifr.parse(f, { pick: ['DateTimeOriginal', 'CreateDate'], reviveValues: false });
      when = exifDate(meta?.DateTimeOriginal) ?? exifDate(meta?.CreateDate);
    } catch { /* photo sans données */ }
    try {
      const gps = await exifr.gps(f);
      if (gps && Number.isFinite(gps.latitude) && Number.isFinite(gps.longitude) && !(gps.latitude === 0 && gps.longitude === 0)) {
        lat = gps.latitude; lng = gps.longitude;
      }
    } catch { /* pas de position */ }
    out.push({ uri: URL.createObjectURL(f), when, lat, lng });
    onProgress?.(i + 1);
  }
  return out;
}

const meters = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) =>
  Math.hypot((a.lat - b.lat) * 111320, (a.lng - b.lng) * 111320 * Math.cos((b.lat * Math.PI) / 180));
const hours = (a: string, b: string) => Math.abs(new Date(b).getTime() - new Date(a).getTime()) / 3600000;

/** Range les photos datées et situées en groupes « même endroit, même moment ». */
export function groupPhotos(photos: PhotoInfo[]): Group[] {
  const located = photos.filter((p) => p.when && p.lat != null && p.lng != null).sort((a, b) => a.when!.localeCompare(b.when!));
  const groups: Group[] = [];
  for (const p of located) {
    const day = p.when!.slice(0, 10);
    const g = groups[groups.length - 1];
    const pt = { lat: p.lat!, lng: p.lng! };
    if (g && g.day === day && meters(g, pt) <= SAME_PLACE_M && hours(g.last, p.when!) < NEW_VISIT_GAP_H) {
      const n = g.photos.length;
      g.lat = (g.lat * n + pt.lat) / (n + 1); g.lng = (g.lng * n + pt.lng) / (n + 1);
      g.photos.push(p); g.last = p.when!;
    } else {
      groups.push({ day, first: p.when!, last: p.when!, lat: pt.lat, lng: pt.lng, photos: [p] });
    }
  }
  // Photos sans position mais datées : rattachées au groupe le plus proche dans le temps, le même jour.
  for (const p of photos.filter((x) => x.when && (x.lat == null || x.lng == null))) {
    const same = groups.filter((g) => g.day === p.when!.slice(0, 10));
    if (!same.length) continue;
    same.sort((a, b) => hours(a.first, p.when!) - hours(b.first, p.when!))[0].photos.push(p);
  }
  // Trop de groupes : on garde les plus fournis (en respectant l'ordre du voyage).
  if (groups.length > MAX_GROUPS) {
    const keep = new Set(groups.slice().sort((a, b) => b.photos.length - a.photos.length).slice(0, MAX_GROUPS));
    return groups.filter((g) => keep.has(g));
  }
  return groups;
}

// ---------- Type de lieu Google → catégorie FriendTrip ----------
const RULES: [Category, RegExp][] = [
  ['hotel', /^(lodging|hotel|motel|hostel|resort_hotel|bed_and_breakfast|guest_house|campground|inn)$/],
  ['cafe', /^(cafe|coffee_shop|bakery|breakfast_restaurant|brunch_restaurant|tea_house|ice_cream_shop|dessert_shop|pastry_shop)$/],
  ['bar', /^(bar|pub|wine_bar|night_club|cocktail_bar|beer_garden|lounge_bar)$/],
  ['restaurant', /restaurant$|^(meal_takeaway|meal_delivery|food_court|diner|steak_house|pizzeria)$/],
  ['beach', /^beach$/],
  ['nature', /^(park|national_park|state_park|hiking_area|garden|botanical_garden|natural_feature|nature_preserve|lake|mountain|scenic_spot|viewpoint)$/],
  ['visit', /^(museum|art_gallery|church|cathedral|mosque|synagogue|hindu_temple|buddhist_temple|place_of_worship|historical_landmark|historical_place|monument|castle|palace|tourist_attraction|cultural_landmark|plaza|library|performing_arts_theater|observation_deck)$/],
  ['activity', /^(amusement_park|aquarium|zoo|spa|stadium|water_park|bowling_alley|marina|golf_course|ski_resort|casino|movie_theater|tour_agency|adventure_sports_center)$/],
  ['shopping', /store$|^(shopping_mall|market|supermarket|department_store|gift_shop|flea_market)$/],
  ['transport', /^(airport|train_station|bus_station|transit_station|subway_station|ferry_terminal|car_rental|light_rail_station)$/],
];
export function categoryFromTypes(types: string[]): Category {
  for (const [cat, re] of RULES) if (types.some((t) => re.test(t))) return cat;
  return 'other';
}
const FOOD = new Set<Category>(['restaurant', 'cafe', 'bar']);
const GENERIC = /^(route|street_address|premise|subpremise|point_of_interest|establishment|locality|political|neighborhood|sublocality|postal_code|parking|atm|bus_stop|public_bathroom|toilet|telecommunications_service_provider|corporate_office)$/;
const LATIN = /[A-Za-zÀ-ÿ]{3}/;

function slotOf(when: string, cat: Category): Slot {
  const h = Number(when.slice(11, 13)) + Number(when.slice(14, 16)) / 60;
  let s: Slot = h < 11 ? 'morning' : h < 15 ? 'lunch' : h < 18.5 ? 'afternoon' : h < 22.5 ? 'dinner' : 'evening';
  if (!FOOD.has(cat) && s === 'lunch') s = 'afternoon';
  if (!FOOD.has(cat) && s === 'dinner') s = 'evening';
  if (cat === 'hotel') s = 'evening';
  return s;
}

/** Choisit, parmi les lieux autour d'un groupe de photos, le plus probable (le plus proche, sauf les « non-lieux »). */
/** Distance max (m) entre la photo et le lieu pour être sûr. Au-delà, l'adresse est marquée « à vérifier ». */
const CLOSE_M = 50;

function best(cands: Candidate[], g: Group): Candidate | null {
  const h = Number(g.first.slice(11, 13));
  const meal = (h >= 11 && h < 15) || (h >= 19 && h < 23);
  let top: Candidate | null = null; let score = Infinity;
  const close = cands.filter((c) => meters(c, g) <= CLOSE_M);
  (close.length ? close : cands).forEach((c, i) => {
    const real = c.types.filter((t) => !GENERIC.test(t));
    let s = i * 10 + meters(c, g) / 10;           // le plus proche d'abord
    if (!real.length) s += 60;                     // une rue, un bâtiment sans nom utile
    if (!LATIN.test(c.name)) s += 25;              // nom seulement en thaï, japonais… : moins lisible pour les amis
    if (c.types.some((t) => /^(public_bathroom|toilet|atm|parking)$/.test(t))) s += 200;
    const cat = categoryFromTypes(c.types);
    if (meal && FOOD.has(cat)) s -= 15;            // à l'heure du repas, plutôt un restaurant
    if (cat === 'other') s += 10;
    if (s < score) { score = s; top = c; }
  });
  return top;
}

async function nearby(points: { lat: number; lng: number }[]): Promise<{ results: { candidates: Candidate[]; limited?: boolean }[]; ok: boolean }> {
  const { data, error } = await supabase.functions.invoke('google-places', { body: { action: 'nearby', points } });
  if (error || !data || !Array.isArray(data.results)) return { results: points.map(() => ({ candidates: [] })), ok: false };
  return { results: data.results, ok: true };
}

/** Tout le travail : lire les photos, regrouper, retrouver les lieux, construire les jours et les étapes. */
export async function buildTripFromPhotos(files: File[], onProgress?: (msg: string) => void): Promise<PhotoTrip | { error: 'nodate' | 'nogps' | 'empty' | 'places' }> {
  if (!files.length) return { error: 'empty' };
  const photos = await readPhotos(files, (n) => onProgress?.(`Lecture des photos… ${n}/${files.length}`));
  const dated = photos.filter((p) => p.when).length;
  const located = photos.filter((p) => p.lat != null).length;
  if (!dated) return { error: 'nodate' };
  const groups = groupPhotos(photos);
  if (!groups.length) return { error: 'nogps' };

  // Lieux autour de chaque groupe, par paquets de 10 (pour afficher l'avancement).
  const cands: Candidate[][] = [];
  let limited = false;
  let okCalls = 0;
  for (let i = 0; i < groups.length; i += 10) {
    onProgress?.(`Recherche des lieux… ${Math.min(i + 10, groups.length)}/${groups.length}`);
    const part = groups.slice(i, i + 10);
    const r = await nearby(part.map((g) => ({ lat: g.lat, lng: g.lng })));
    if (r.ok) okCalls++;
    part.forEach((_, j) => { const x = r.results[j]; if (x?.limited) limited = true; cands.push(x?.candidates ?? []); });
  }

  if (!okCalls) return { error: 'places' };

  // Jours du voyage : de la première à la dernière photo (60 jours au plus).
  const start = groups[0].day;
  const lastDay = groups[groups.length - 1].day;
  const dayIndex = (d: string) => Math.round((new Date(d + 'T12:00:00').getTime() - new Date(start + 'T12:00:00').getTime()) / 86400000) + 1;
  const count = Math.min(60, dayIndex(lastDay));
  const end = new Date(new Date(start + 'T12:00:00').getTime() + (count - 1) * 86400000).toISOString().slice(0, 10);

  // Adresses : une par groupe (deux groupes du même jour au même lieu Google n'en font qu'une).
  const items: Found[] = [];
  const seen = new Map<string, number>();
  let unnamed = 0;
  const dayCity: Map<number, { city: string; cc: string | null }[]> = new Map();
  groups.forEach((g, i) => {
    const d = dayIndex(g.day);
    if (d > count) return;
    const c = best(cands[i], g);
    const any = c ?? cands[i][0] ?? null;
    if (any?.city) { const l = dayCity.get(d) ?? []; l.push({ city: any.city, cc: any.cc }); dayCity.set(d, l); }
    // Pas de lieu reconnu (balade, route, plage sauvage…) : on n'invente pas d'adresse, la personne ajoutera si besoin.
    if (!c) { unnamed++; return; }
    // Même lieu Google déjà vu (l'hôtel chaque soir, deux séries de photos au même endroit) : une seule adresse.
    const key = c.google_id;
    const pics = g.photos.slice(0, 4).map((p) => p.uri);
    if (seen.has(key)) { const it = items[seen.get(key)!]; it.photos = [...(it.photos ?? []), ...pics].slice(0, 8); return; }
    const cat = categoryFromTypes(c.types);
    const uncertain = meters(c, g) > 30 || !c.types.some((t) => !GENERIC.test(t));
    items.push({
      name: c.name, city: any?.city ?? null, day: d, category: cat, slot: slotOf(g.first, cat), uncertain,
      verdict: null, rating: null, pros: null, cons: null, price: null, unit: 'total', keep: true,
      g: c.place_id ? { status: 'found', placeId: c.place_id, googleId: c.google_id, address: c.address } : { status: 'missing' },
      photos: pics,
      alts: cands[i].filter((x) => x.google_id !== c.google_id).slice(0, 4)
        .map((x) => ({ name: x.name, placeId: x.place_id, googleId: x.google_id, address: x.address, category: categoryFromTypes(x.types) })),
    });
    seen.set(key, items.length - 1);
  });

  // Ville de chaque jour (la plus fréquente), puis étapes = jours consécutifs dans la même ville.
  const cityOf: ({ city: string; cc: string | null } | null)[] = [];
  for (let d = 1; d <= count; d++) {
    const l = dayCity.get(d) ?? [];
    const tally = new Map<string, { n: number; v: { city: string; cc: string | null } }>();
    l.forEach((v) => { const k = v.city; const t = tally.get(k); if (t) t.n++; else tally.set(k, { n: 1, v }); });
    const top = [...tally.values()].sort((a, b) => b.n - a.n)[0]?.v ?? null;
    cityOf.push(top ?? cityOf[d - 2] ?? null);
  }
  for (let d = 0; d < count && !cityOf[0]; d++) if (cityOf[d]) cityOf[0] = cityOf[d];
  const stops: PhotoTrip['stops'] = [];
  cityOf.forEach((c) => {
    const label = c?.city ?? '';
    const prev = stops[stops.length - 1];
    if (prev && prev.city === label) prev.days++;
    else stops.push({ city: label, cc: c?.cc ?? null, days: 1 });
  });

  return { start, end, stops, items, stats: { total: photos.length, dated, located, groups: groups.length, unnamed, limited } };
}
