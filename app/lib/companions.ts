import { supabase } from './supabase';

/*
 * Compagnons de voyage : le propriétaire indique avec qui il est parti.
 * Chaque compagnon peut « reprendre » le voyage : il en reçoit une copie (mêmes étapes,
 * jours et adresses, sans les avis) où il met ses propres avis. On voit ensuite
 * l'avis de chacun sur les mêmes adresses. Les droits sont vérifiés par la base.
 */
export interface Mate { id: string; username: string | null; display_name: string; avatar_path: string | null }
export interface Companion { user: Mate; status: 'invite' | 'accepte' | 'refuse'; copy_trip_id: string | null }
export interface Invitation { trip_id: string; title: string; owner: Mate | null; start_date: string | null }
export interface OtherView {
  tripId: string; who: Mate; verdict: string | null; rating: number | null; review: string | null; pros: string | null; cons: string | null;
}

const MATE = 'id, username, display_name, avatar_path';

export async function listCompanions(tripId: string): Promise<Companion[]> {
  const { data } = await supabase.from('trip_companions')
    .select(`status, copy_trip_id, user:profiles!trip_companions_user_id_fkey(${MATE})`)
    .eq('trip_id', tripId).neq('status', 'refuse').order('created_at');
  return ((data ?? []) as unknown as Companion[]).filter((c) => c.user);
}

export async function addCompanions(tripId: string, me: string, userIds: string[]) {
  if (!userIds.length) return;
  const { error } = await supabase.from('trip_companions')
    .upsert(userIds.map((u) => ({ trip_id: tripId, user_id: u, added_by: me })), { onConflict: 'trip_id,user_id', ignoreDuplicates: true });
  if (error) throw new Error(error.message);
}

export async function removeCompanion(tripId: string, userId: string) {
  const { error } = await supabase.from('trip_companions').delete().eq('trip_id', tripId).eq('user_id', userId);
  if (error) throw new Error(error.message);
}

/** Reprend le voyage : renvoie l'identifiant de « ma version » (créée si besoin). */
export async function reprendreVoyage(tripId: string): Promise<string> {
  const { data, error } = await supabase.rpc('reprendre_voyage', { p_trip: tripId });
  if (error || !data) throw new Error(error?.message ?? 'Impossible de reprendre ce voyage.');
  return data as string;
}

export async function declineCompanion(tripId: string, me: string) {
  const { error } = await supabase.from('trip_companions').update({ status: 'refuse' }).eq('trip_id', tripId).eq('user_id', me);
  if (error) throw new Error(error.message);
}

/** Voyages où l'on m'a indiqué comme compagnon, pas encore repris. */
export async function myInvitations(me: string): Promise<Invitation[]> {
  const { data } = await supabase.from('trip_companions')
    .select(`trip_id, trip:trips!trip_companions_trip_id_fkey(title, start_date, owner:profiles!trips_owner_id_fkey(${MATE}))`)
    .eq('user_id', me).eq('status', 'invite').order('created_at', { ascending: false });
  return ((data ?? []) as unknown as { trip_id: string; trip: { title: string; start_date: string | null; owner: Mate | null } | null }[])
    .filter((r) => r.trip)
    .map((r) => ({ trip_id: r.trip_id, title: r.trip!.title, owner: r.trip!.owner, start_date: r.trip!.start_date }));
}

/** Les autres versions du même voyage (original + versions des compagnons), sauf celle affichée. */
export async function travelVersions(trip: { id: string; source_trip_id?: string | null }): Promise<{ tripId: string; who: Mate; original: boolean }[]> {
  const rootId = trip.source_trip_id ?? trip.id;
  const [root, comps] = await Promise.all([
    supabase.from('trips').select(`id, owner:profiles!trips_owner_id_fkey(${MATE})`).eq('id', rootId).maybeSingle(),
    supabase.from('trip_companions').select(`copy_trip_id, user:profiles!trip_companions_user_id_fkey(${MATE})`)
      .eq('trip_id', rootId).eq('status', 'accepte').not('copy_trip_id', 'is', null),
  ]);
  const out: { tripId: string; who: Mate; original: boolean }[] = [];
  const r = root.data as unknown as { id: string; owner: Mate | null } | null;
  if (r?.owner) out.push({ tripId: r.id, who: r.owner, original: true });
  for (const c of (comps.data ?? []) as unknown as { copy_trip_id: string; user: Mate | null }[]) {
    if (c.user) out.push({ tripId: c.copy_trip_id, who: c.user, original: false });
  }
  // On ne garde que les versions que la base nous laisse voir.
  if (!out.length) return [];
  const { data: visible } = await supabase.from('trips').select('id').in('id', out.map((o) => o.tripId));
  const ok = new Set(((visible ?? []) as { id: string }[]).map((v) => v.id));
  return out.filter((o) => ok.has(o.tripId) && o.tripId !== trip.id);
}

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
/** Clé pour retrouver « la même adresse » d'une version à l'autre. */
export function addressKey(a: { place_id?: string | null; title: string; places?: { name?: string | null } | null }) {
  return a.place_id ? `p:${a.place_id}` : `t:${norm(a.places?.name ?? a.title)}`;
}

/** Avis des autres voyageurs, rangés par adresse. Seules les adresses avec un avis sont gardées. */
export async function otherViews(versions: { tripId: string; who: Mate }[]): Promise<Map<string, OtherView[]>> {
  const map = new Map<string, OtherView[]>();
  if (!versions.length) return map;
  const { data } = await supabase.from('activities')
    .select('trip_id, place_id, title, verdict, rating, review, pros, cons, places(name)')
    .in('trip_id', versions.map((v) => v.tripId));
  for (const a of (data ?? []) as unknown as { trip_id: string; place_id: string | null; title: string; verdict: string | null; rating: number | null; review: string | null; pros: string | null; cons: string | null; places: { name: string } | { name: string }[] | null }[]) {
    if (!a.verdict && !a.rating && !a.review && !a.pros && !a.cons) continue;
    const who = versions.find((v) => v.tripId === a.trip_id)?.who;
    if (!who) continue;
    const places = Array.isArray(a.places) ? a.places[0] ?? null : a.places;
    const k = addressKey({ place_id: a.place_id, title: a.title, places });
    const list = map.get(k) ?? [];
    list.push({ tripId: a.trip_id, who, verdict: a.verdict, rating: a.rating, review: a.review, pros: a.pros, cons: a.cons });
    map.set(k, list);
    // Une même adresse peut être reliée par le lieu dans une version et par le nom dans une autre.
    if (a.place_id) {
      const tk = addressKey({ title: a.title, places });
      map.set(tk, [...(map.get(tk) ?? []), list[list.length - 1]!]);
    }
  }
  return map;
}
