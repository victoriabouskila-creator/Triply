import AsyncStorage from '@react-native-async-storage/async-storage';
import { categoryOf, type Category, type Slot } from './addresses';
import { resolveGoogle } from './google';
import { liveCity } from './livecoords';
import { supabase } from './supabase';
import { uploadTripPhotos } from './tripPhotos';

// Outils partagés pour « raconter son voyage » : lieux trouvés par l'IA, vérification Google,
// enregistrement jour par jour, et brouillon gardé sur l'appareil.

export interface Found {
  name: string; city: string | null; day: number | null; category: Category; slot: Slot | null;
  /** Numéro de l'étape (1, 2…) donné par l'IA quand le voyage est créé depuis le récit. */
  stop?: number | null;
  verdict: 'yes' | 'meh' | 'no' | null; rating: number | null; pros: string | null; cons: string | null;
  price: number | null; unit: 'total' | 'night' | 'person'; keep: boolean;
  /** Vérification Google : lieu retrouvé (adresse, lien) ou non. */
  g?: { status: 'loading' | 'found' | 'missing' | 'off'; placeId?: string | null; googleId?: string | null; address?: string | null };
  editing?: boolean; query?: string;
  /** Adresse trouvée à plus de 30 m ou sans nom précis : à vérifier (affiché en orange). */
  uncertain?: boolean;
  /** Photos choisies dans la galerie, envoyées à l'enregistrement. */
  photos?: string[];
  /** Autres lieux Google tout près de la photo (pour corriger en un toucher). */
  alts?: { name: string; placeId: string | null; googleId: string; address: string | null; category: import('./addresses').Category }[];
}

export interface PlaceStop { label: string; country_code: string | null }

export const strip = (x: string) => x.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

export function daysBetween(start: string, end: string): string[] {
  const out: string[] = [];
  const d = new Date(start + 'T12:00:00'); const e = new Date(end + 'T12:00:00');
  while (d <= e && out.length < 60) { out.push(d.toISOString().slice(0, 10)); d.setDate(d.getDate() + 1); }
  return out;
}

/** Erreur lisible renvoyée par une fonction serveur. */
export async function functionError(e: unknown, data: unknown): Promise<string | null> {
  let m = (data as { error?: string } | null)?.error ?? null;
  if (!m && e) { try { m = (await (e as { context?: Response })?.context?.json())?.error ?? null; } catch { /* */ } }
  return m ?? (e ? 'L’IA n’a pas pu lire votre récit. Réessayez.' : null);
}

/** Cherche chaque lieu sur Google autour de sa ville ; met à jour la liste au fil des réponses. */
export async function checkGoogle(list: Found[], stopOf: (f: Found) => PlaceStop | undefined, update: (i: number, g: Found['g']) => void) {
  const near = new Map<string, Promise<{ lat: number; lng: number } | null>>();
  await Promise.all(list.map(async (f, i) => {
    if (f.g?.status === 'found' || f.g?.status === 'missing') return;
    update(i, { status: 'loading' });
    const stop = stopOf(f);
    const key = stop ? `${stop.label}|${stop.country_code}` : '';
    if (stop && !near.has(key)) near.set(key, liveCity(stop.label, stop.country_code));
    const n = stop ? await near.get(key)! : null;
    const r = await resolveGoogle({ name: f.name, city: f.city ?? stop?.label ?? null, cc: stop?.country_code ?? null, near: n, kind: 'place' });
    update(i, r === null ? { status: 'off' } : r.found && r.place_id
      ? { status: 'found', placeId: r.place_id, googleId: r.google_id ?? null, address: r.address ?? null } : { status: 'missing' });
  }));
}

/**
 * Enregistre les adresses cochées dans un voyage existant (jours et étapes déjà créés).
 * Renvoie le nombre d'adresses ajoutées et le premier jour concerné.
 */
export async function savePlaces(input: {
  me: string; tripId: string; items: Found[];
  dayOf: (f: Found) => { id: string; stop: (PlaceStop & { id?: string }) | undefined } | undefined;
  onProgress?: (msg: string) => void;
}): Promise<{ added: number; firstDay: string | null }> {
  const { me, tripId } = input;
  const chosen = input.items.filter((x) => x.keep);
  const nearBy = new Map<string, { lat: number; lng: number } | null>();
  const { data: already } = await supabase.from('activities').select('place_id').eq('trip_id', tripId);
  const have = new Set((already ?? []).map((a) => a.place_id).filter(Boolean));
  let firstDay: string | null = null;
  let added = 0;
  for (let i = 0; i < chosen.length; i++) {
    const f = chosen[i];
    input.onProgress?.(`Ajout de ${f.name} (${i + 1}/${chosen.length})…`);
    const day = input.dayOf(f);
    if (!day) continue;
    const stop = day.stop;
    let pid = f.g?.status === 'found' ? f.g.placeId ?? null : null;
    if (!pid && f.g?.status !== 'missing') {
      const key = stop ? `${stop.label}|${stop.country_code}` : '';
      if (stop && !nearBy.has(key)) nearBy.set(key, await liveCity(stop.label, stop.country_code));
      const g = await resolveGoogle({ name: f.name, city: f.city ?? stop?.label ?? null, cc: stop?.country_code ?? null, near: stop ? nearBy.get(key) ?? null : null, kind: 'place' });
      pid = g?.found ? g.place_id ?? null : null;
    }
    if (pid && have.has(pid)) continue; // déjà dans le voyage
    if (!pid) {
      const { data: p, error: pe } = await supabase.from('places').insert({
        provider: 'user', name: f.name, address: f.city ?? stop?.label ?? null, country_code: stop?.country_code ?? null, category: f.category, created_by: me,
      }).select('id').single();
      if (pe || !p) throw new Error(pe?.message ?? 'Lieu non enregistré.');
      pid = p.id as string;
    }
    have.add(pid);
    const slot = f.slot ?? categoryOf(f.category)?.slot ?? 'afternoon';
    const { count } = await supabase.from('activities').select('id', { count: 'exact', head: true }).eq('day_id', day.id).eq('slot', slot);
    const { data: act, error: ie } = await supabase.from('activities').insert({
      trip_id: tripId, day_id: day.id, position: count ?? 0, origin: 'user', title: f.name, category: f.category, slot, place_id: pid,
      rating: f.rating, verdict: f.verdict, pros: f.pros, cons: f.cons, actual_cost: f.price ? { amount: f.price, unit: f.unit } : null, done: true,
    }).select('id').single();
    if (ie || !act) throw new Error(ie?.message ?? 'Adresse non enregistrée.');
    if (f.photos?.length) {
      input.onProgress?.(`Envoi des photos de ${f.name}…`);
      await uploadTripPhotos({ me, tripId, activityId: act.id as string, uris: f.photos });
    }
    if (f.verdict) {
      await supabase.from('recommendations').insert({
        author_id: me, place_id: pid, source_trip_id: tripId, visibility: 'friends', rating: f.rating, verdict: f.verdict, category: f.category,
        comment: [f.pros && `+ ${f.pros}`, f.cons && `− ${f.cons}`].filter(Boolean).join('\n').slice(0, 1000) || null,
        price: f.price ? { amount: f.price, unit: f.unit } : null,
      });
    }
    firstDay = firstDay ?? day.id;
    added++;
  }
  return { added, firstDay };
}

// ---------- Brouillon gardé sur l'appareil ----------
// Le récit en cours n'est jamais perdu : il est enregistré à chaque modification et repris à l'ouverture.

export async function loadDraft<T>(key: string): Promise<(T & { savedAt: string }) | null> {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return null;
    const d = JSON.parse(raw);
    // Sur le web, les photos choisies ne survivent pas à un rechargement de la page.
    if (Array.isArray(d?.items)) d.items = d.items.map((f: Found) => ({ ...f, photos: (f.photos ?? []).filter((u) => !u.startsWith('blob:')), editing: false }));
    return d;
  } catch { return null; }
}

export async function saveDraft(key: string, value: object) {
  try { await AsyncStorage.setItem(key, JSON.stringify({ ...value, savedAt: new Date().toISOString() })); } catch { /* stockage indisponible */ }
}

export async function clearDraft(key: string) {
  try { await AsyncStorage.removeItem(key); } catch { /* */ }
}

/** « il y a 5 min », « hier à 18 h 20 »… pour dire d'où vient le brouillon. */
export function savedWhen(iso: string): string {
  const d = new Date(iso);
  const mins = Math.round((Date.now() - d.getTime()) / 60000);
  if (mins < 1) return 'à l’instant';
  if (mins < 60) return `il y a ${mins} min`;
  const sameDay = new Date().toDateString() === d.toDateString();
  const hm = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }).replace(':', ' h ');
  return sameDay ? `aujourd’hui à ${hm}` : `le ${d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })} à ${hm}`;
}
