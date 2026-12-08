import { decode } from 'base64-arraybuffer';
import * as ImagePicker from 'expo-image-picker';
import { preparePostPhoto } from './posts';
import { supabase } from './supabase';

// Photos personnelles d'un voyage (bucket privé « trip-photos ») : visibles par les mêmes personnes que le voyage.
export const MAX_PHOTOS_PER_ADDRESS = 6;

export interface TripPhoto { id: string; trip_id: string; activity_id: string | null; path: string; width: number | null; height: number | null; position: number; url?: string }

/** Choisit une ou plusieurs photos dans la galerie (aucun envoi à ce stade). */
export async function pickTripPhotos(limit: number): Promise<{ uri: string }[]> {
  if (limit <= 0) return [];
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: limit, quality: 1 });
  if (res.canceled || !res.assets) return [];
  return res.assets.slice(0, limit).map((a) => ({ uri: a.uri }));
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
