import { decode } from 'base64-arraybuffer';
import * as ImagePicker from 'expo-image-picker';
import { preparePostPhoto } from './posts';
import { supabase } from './supabase';

// Photos personnelles d'un voyage (bucket privé « trip-photos ») : visibles par les mêmes personnes que le voyage.
export const MAX_PHOTOS_PER_ADDRESS = 10;

export interface TripPhoto { id: string; trip_id: string; activity_id: string | null; path: string; width: number | null; height: number | null; position: number; url?: string }

export interface PickedPhoto { uri: string; lat: number | null; lng: number | null; date: string | null }

/** Choisit une ou plusieurs photos dans la galerie, avec leur lieu et leur date quand le téléphone les a notés. */
export async function pickTripPhotos(limit: number): Promise<PickedPhoto[]> {
  if (limit <= 0) return [];
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: limit, quality: 1, exif: true });
  if (res.canceled || !res.assets) return [];
  return res.assets.slice(0, limit).map((a) => ({ uri: a.uri, ...readExif(a.exif as Record<string, unknown> | null | undefined) }));
}

// Lieu (GPS) et date de prise de vue, selon les formats iPhone et Android.
function readExif(exif: Record<string, unknown> | null | undefined): { lat: number | null; lng: number | null; date: string | null } {
  if (!exif) return { lat: null, lng: null, date: null };
  const gps = (exif['{GPS}'] as Record<string, unknown> | undefined) ?? exif;
  const num = (v: unknown) => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() && !Number.isNaN(Number(v)) ? Number(v) : null);
  let lat = num(gps.Latitude ?? gps.GPSLatitude);
  let lng = num(gps.Longitude ?? gps.GPSLongitude);
  const latRef = String(gps.LatitudeRef ?? gps.GPSLatitudeRef ?? '');
  const lngRef = String(gps.LongitudeRef ?? gps.GPSLongitudeRef ?? '');
  if (lat != null && latRef === 'S' && lat > 0) lat = -lat;
  if (lng != null && lngRef === 'W' && lng > 0) lng = -lng;
  if (lat === 0 && lng === 0) { lat = null; lng = null; }
  const sub = (exif['{Exif}'] as Record<string, unknown> | undefined) ?? exif;
  const raw = String(sub.DateTimeOriginal ?? exif.DateTimeOriginal ?? exif.DateTime ?? '');
  const m = raw.match(/^(\d{4})[:-](\d{2})[:-](\d{2})/);
  return { lat, lng, date: m ? `${m[1]}-${m[2]}-${m[3]}` : null };
}

const meters = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) =>
  Math.hypot((a.lat - b.lat) * 111_000, (a.lng - b.lng) * 111_000 * Math.cos((a.lat * Math.PI) / 180));

/**
 * Range chaque photo sous l'adresse où elle a été prise (à moins de 400 m),
 * sinon sous la seule adresse du jour de la photo ; le reste va dans « Photos du voyage ».
 */
export function sortPhotos(photos: PickedPhoto[], acts: { id: string; day_id: string; lat?: number | null; lng?: number | null }[], days: { id: string; date: string | null }[]) {
  return photos.map((p) => {
    if (p.lat != null && p.lng != null) {
      let best: { id: string; d: number } | null = null;
      for (const a of acts) {
        if (a.lat == null || a.lng == null) continue;
        const d = meters({ lat: p.lat, lng: p.lng }, { lat: a.lat, lng: a.lng });
        if (d < 400 && (!best || d < best.d)) best = { id: a.id, d };
      }
      if (best) return { ...p, activityId: best.id as string | null };
    }
    if (p.date) {
      const day = days.find((d) => d.date === p.date);
      const ofDay = day ? acts.filter((a) => a.day_id === day.id) : [];
      if (ofDay.length === 1) return { ...p, activityId: ofDay[0].id as string | null };
    }
    return { ...p, activityId: null as string | null };
  });
}

export async function listTripPhotos(tripId: string): Promise<TripPhoto[]> {
  const { data } = await supabase.from('trip_photos').select('id, trip_id, activity_id, path, width, height, position')
    .eq('trip_id', tripId).order('position').order('created_at');
  const list = (data ?? []) as TripPhoto[];
  if (!list.length) return [];
  const { data: signed } = await supabase.storage.from('trip-photos').createSignedUrls(list.map((p) => p.path), 3600);
  const byPath = new Map((signed ?? []).filter((s) => s.signedUrl && s.path).map((s) => [s.path as string, s.signedUrl as string]));
  return list.map((p) => ({ ...p, url: byPath.get(p.path) }));
}

/** Compresse puis envoie les photos ; renvoie le nombre de photos ajoutées. */
export async function uploadTripPhotos(input: { me: string; tripId: string; activityId: string | null; uris: string[]; startAt?: number }): Promise<number> {
  let n = 0;
  for (let i = 0; i < input.uris.length; i++) {
    const p = await preparePostPhoto(input.uris[i]);
    const path = `${input.tripId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
    const up = await supabase.storage.from('trip-photos').upload(path, decode(p.base64), { contentType: 'image/jpeg', upsert: false });
    if (up.error) throw new Error(up.error.message);
    const { error } = await supabase.from('trip_photos').insert({
      trip_id: input.tripId, activity_id: input.activityId, owner_id: input.me, path, width: p.width, height: p.height, position: (input.startAt ?? 0) + i,
    });
    if (error) { await supabase.storage.from('trip-photos').remove([path]); throw new Error(error.message); }
    n++;
  }
  return n;
}

export async function deleteTripPhoto(p: { id: string; path: string }) {
  const { error } = await supabase.from('trip_photos').delete().eq('id', p.id);
  if (error) throw new Error(error.message);
  await supabase.storage.from('trip-photos').remove([p.path]);
}

// Petites listes de photos pour les cartes du fil (mises en cache le temps de la session).
const cache = new Map<string, Promise<TripPhoto[]>>();
export function tripPhotosCached(tripId: string): Promise<TripPhoto[]> {
  let p = cache.get(tripId);
  if (!p) { p = listTripPhotos(tripId).catch(() => []); cache.set(tripId, p); }
  return p;
}
export function forgetTripPhotos(tripId: string) { cache.delete(tripId); }

/** Met une photo en tête du voyage (première après l'image FriendTrip, ou tout en premier si elle est retirée). */
export async function movePhotoFirst(list: TripPhoto[], photoId: string) {
  const ordered = [list.find((p) => p.id === photoId)!, ...list.filter((p) => p.id !== photoId)].filter(Boolean);
  for (let i = 0; i < ordered.length; i++) {
    if (ordered[i].position !== i) await supabase.from('trip_photos').update({ position: i }).eq('id', ordered[i].id);
  }
}
