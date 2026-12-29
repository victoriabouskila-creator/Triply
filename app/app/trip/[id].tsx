import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Linking, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { BackHeader } from '@/components/Header';
import { Scene, Shade } from '@/components/Scene';
import { TRIP_SELECT, tripScene } from '@/components/TripCard';
import { MODE_STYLE, TripMap, type Leg, type MapPoint } from '@/components/TripMap';
import { ideasFor } from '@/lib/ideas';
import { Avatar, Button, Card, Certified, Chip, EmptyState, ErrorText, Field, Screen, Stars, VisibilityPicker } from '@/components/ui';
import { ReviewPrompt } from '@/components/ReviewPrompt';
import { useAuth } from '@/lib/auth';
import { formatDateRange, t } from '@/lib/i18n';
import { liveCity, livePlace, mapsSearchUrl } from '@/lib/livecoords';
import { generateProgram as runProgram } from '@/lib/itinerary';
import { FUTURE_TRIPS } from '@/lib/features';
import { AddressCard } from '@/components/AddressCard';
import { TripGallery } from '@/components/TripGallery';
import { TripCompanions } from '@/components/TripCompanions';
import { addressKey, otherViews, type OtherView } from '@/lib/companions';
import { MASCOT, MASCOT_NAME } from '@/lib/mascot';
import { PhotoViewer } from '@/components/PhotoViewer';
import { deleteTripPhoto, forgetTripPhotos, listTripPhotos, MAX_PHOTOS_PER_ADDRESS, movePhotoFirst, pickTripPhotos, sortPhotos, uploadTripPhotos, type TripPhoto } from '@/lib/tripPhotos';
import { addTripToBoard, ensureIdeas, listMyBoards } from '@/lib/boards';
import { supabase } from '@/lib/supabase';
import { colors, fonts, HIT, radius, shadow, space, type } from '@/lib/theme';
import { fmtEur, type PriceUnit } from '@/lib/pricing';
import { needsReview, type Continent, type Trip, type Visibility } from '@/lib/types';

interface Day { id: string; day_index: number; date: string | null; title: string | null; stop_id: string | null }
type Slot = 'morning' | 'lunch' | 'afternoon' | 'dinner' | 'evening';
interface Activity {
  id: string; day_id: string; slot: Slot; position: number; title: string;
  origin?: string | null; notes?: string | null; place_id?: string | null; place_hint?: string | null;
  est_cost?: { min?: number | null; max?: number | null } | null;
  actual_cost?: { amount: number; unit?: string | null } | null;
  done?: boolean | null; rating?: number | null; review?: string | null;
  category?: string | null; verdict?: string | null; pros?: string | null; cons?: string | null; link?: string | null;
  places?: { name: string; address?: string | null; lat: number | null; lng: number | null; verified_at?: string | null; created_by?: string | null; provider?: string | null; coords_at?: string | null; external_id?: string | null } | null;
  // Recommandation d'un ami : visible seulement si l'utilisateur peut lire le voyage source (RLS).
  recommendation?: { id: string; source_trip_id: string | null; author: { display_name: string } | null } | null;
}
const ACT_SELECT = 'id, day_id, slot, position, title, origin, notes, place_id, place_hint, est_cost, actual_cost, done, rating, review, category, verdict, pros, cons, link, places(name, address, lat, lng, verified_at, created_by, provider, coords_at, external_id), recommendation:recommendations(id, source_trip_id, author:profiles!recommendations_author_id_fkey(display_name))';

// Estimation IA d'une activité (moyenne min/max) ; 0 si aucune estimation.
function estimateOf(a: Activity): number {
  const c = a.est_cost;
  if (!c) return 0;
  if (c.min != null && c.max != null) return (c.min + c.max) / 2;
  return c.max ?? c.min ?? 0;
}

const SLOTS: { value: Slot; label: string }[] = [
  { value: 'morning', label: 'Matin' },
  { value: 'lunch', label: 'Déjeuner' },
  { value: 'afternoon', label: 'Après-midi' },
  { value: 'dinner', label: 'Dîner' },
  { value: 'evening', label: 'Soirée' },
];

export default function TripDetail() {
  const { id, nouveau, avis, jour, raconter, ajoutees, repris } = useLocalSearchParams<{ id: string; nouveau?: string; avis?: string; jour?: string; raconter?: string; ajoutees?: string; repris?: string }>();
  const { session } = useAuth();
  const router = useRouter();
  const [trip, setTrip] = useState<Trip | null>(null);
  const [days, setDays] = useState<Day[]>([]);
  const [continents, setContinents] = useState<Continent[]>([]);
  const [saved, setSaved] = useState(false);
  const [state, setState] = useState<'loading' | 'ok' | 'denied'>('loading');
  const [error, setError] = useState<string | null>(null);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [addingDay, setAddingDay] = useState<string | null>(null);
  const [newTitle, setNewTitle] = useState('');
  const [newSlot, setNewSlot] = useState<Slot>('morning');
  const [newPlace, setNewPlace] = useState('');
  const [addrFor, setAddrFor] = useState<string | null>(null);
  const [addrText, setAddrText] = useState('');
  const [selectedDay, setSelectedDay] = useState<string | null>(jour || null);
  useEffect(() => { if (jour) setSelectedDay(jour); }, [jour]);
  const [showRoad, setShowRoad] = useState(false);
  const [ideaDay, setIdeaDay] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [priceFor, setPriceFor] = useState<string | null>(null);
  const [priceText, setPriceText] = useState('');
  const [recFor, setRecFor] = useState<string | null>(null);
  const [recAmount, setRecAmount] = useState('');
  const [recUnit, setRecUnit] = useState<PriceUnit>('total');
  const [recComment, setRecComment] = useState('');
  const [recMsg, setRecMsg] = useState<string | null>(null);

  const me = session?.user.id;
  const isOwner = trip?.owner_id === me;
  const [photos, setPhotos] = useState<TripPhoto[]>([]);
  const [views, setViews] = useState<Map<string, OtherView[]>>(new Map());
  const [viewer, setViewer] = useState<{ list: TripPhoto[]; start: number } | null>(null);
  const [photoBusy, setPhotoBusy] = useState<string | null>(null);
  const [photoMsg, setPhotoMsg] = useState<string | null>(null);

  // Toutes les photos du voyage d'un coup : chacune est rangée sous l'adresse où elle a été prise.
  async function addTripPhotos() {
    if (!me || !id) return;
    setPhotoMsg(null);
    const picked = await pickTripPhotos(40);
    if (!picked.length) return;
    const acts = activities.map((a) => ({ id: a.id, day_id: a.day_id, lat: actCoords[a.id]?.lat ?? a.places?.lat ?? null, lng: actCoords[a.id]?.lng ?? a.places?.lng ?? null }));
    const sorted = sortPhotos(picked, acts, days.map((d) => ({ id: d.id, date: d.date ?? null })));
    const counts = new Map<string, number>();
    photos.forEach((ph) => { if (ph.activity_id) counts.set(ph.activity_id, (counts.get(ph.activity_id) ?? 0) + 1); });
    let placed = 0; let done = 0;
    try {
      for (const ph of sorted) {
        let act = ph.activityId;
        if (act && (counts.get(act) ?? 0) >= MAX_PHOTOS_PER_ADDRESS) act = null;
        if (act) { counts.set(act, (counts.get(act) ?? 0) + 1); placed++; }
        setPhotoBusy(`Envoi des photos… ${done + 1}/${sorted.length}`);
        await uploadTripPhotos({ me, tripId: id, activityId: act, uris: [ph.uri], startAt: photos.length + done });
        done++;
      }
      setPhotoMsg(`${done} photo${done > 1 ? 's' : ''} ajoutée${done > 1 ? 's' : ''}`
        + (placed ? ` : ${placed} rangée${placed > 1 ? 's' : ''} sous vos adresses, ${done - placed} dans « Photos du voyage ».` : '.'));
    } catch (e) {
      setPhotoMsg(`${done} photo${done > 1 ? 's' : ''} ajoutée${done > 1 ? 's' : ''}. ${e instanceof Error ? e.message : 'Envoi interrompu.'}`);
    }
    setPhotoBusy(null);
    forgetTripPhotos(id);
    setPhotos(await listTripPhotos(id));
  }

  async function toggleScene() {
    if (!trip) return;
    const v = !trip.hide_scene;
    const { error: e } = await supabase.from('trips').update({ hide_scene: v }).eq('id', trip.id);
    if (e) setPhotoMsg(e.message); else setTrip({ ...trip, hide_scene: v });
  }
  // Le bouton « Supprimer » du plein écran demande confirmation (fenêtre Triply), puis supprime.
  function deletePhotoAt(k: number) { setAskPhoto(k); }

  async function performPhotoDelete(k: number) {
    const ph = viewer?.list[k];
    if (!ph || !id) return;
    try {
      await deleteTripPhoto(ph);
    } catch (e) {
      setPhotoMsg(e instanceof Error ? e.message : 'Suppression impossible.');
      return;
    }
    forgetTripPhotos(id);
    setPhotos(await listTripPhotos(id));
    setViewer(null);
    setPhotoMsg('Photo supprimée.');
  }

  async function photoFirst(photoId: string) {
    await movePhotoFirst(photos, photoId);
    forgetTripPhotos(id);
    const fresh = await listTripPhotos(id);
    setPhotos(fresh); setViewer(null);
    setPhotoMsg('C’est cette photo que vos amis verront en premier.');
  }

  // Photos d'une adresse précise, directement depuis la page du voyage.
  async function addAddressPhotos(actId: string) {
    if (!me || !id) return;
    const already = photos.filter((ph) => ph.activity_id === actId).length;
    const picked = await pickTripPhotos(MAX_PHOTOS_PER_ADDRESS - already);
    if (!picked.length) return;
    setPhotoBusy('Envoi des photos…');
    try { await uploadTripPhotos({ me, tripId: id, activityId: actId, uris: picked.map((p) => p.uri), startAt: photos.length }); }
    catch (e) { setPhotoMsg(e instanceof Error ? e.message : 'Envoi interrompu.'); }
    setPhotoBusy(null);
    forgetTripPhotos(id);
    setPhotos(await listTripPhotos(id));
  }
  const travelersCount = Math.max(1, (trip as unknown as { travelers?: { count?: number } | null } | null)?.travelers?.count ?? 1);

  const load = useCallback(async () => {
    // La base ne renvoie le voyage QUE si on a le droit de le voir.
    const { data } = await supabase.from('trips').select(`${TRIP_SELECT}, travelers, review, pros, cons, source_trip_id`).eq('id', id).maybeSingle();
    if (!data) { setState('denied'); return; }
    setTrip(data as unknown as Trip);
    listTripPhotos(id).then(setPhotos).catch(() => {});
    const [d, c, s, a] = await Promise.all([
      supabase.from('trip_days').select('id, day_index, date, title, stop_id').eq('trip_id', id).order('day_index'),
      supabase.rpc('trip_continents', { trip: id }),
      supabase.from('saved_trips').select('trip_id').eq('trip_id', id).eq('user_id', me!).maybeSingle(),
      supabase.from('activities').select(ACT_SELECT).eq('trip_id', id).order('position'),
    ]);
    setDays((d.data as Day[]) ?? []);
    // La jointure « places » peut arriver sous forme de tableau : on la ramène à un seul lieu.
    setActivities(((a.data ?? []) as unknown as (Omit<Activity, 'places'> & { places: Activity['places'] | Activity['places'][] })[]).map((x) => ({
      ...x,
      places: Array.isArray(x.places) ? x.places[0] ?? null : x.places ?? null,
    })));
    setContinents((c.data as Continent[]) ?? []);
    setSaved(!!s.data);
    setState('ok');
  }, [id, me]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  async function setVisibility(v: Visibility) {
    setError(null);
    const { error } = await supabase.from('trips').update({ visibility: v }).eq('id', id);
    if (error) setError(error.message); else setTrip((tr) => (tr ? { ...tr, visibility: v } : tr));
  }

  async function toggleSave() {
    setError(null);
    if (saved) {
      // Retirer le ♡ : le voyage sort aussi de tous mes tableaux.
      const { error } = await supabase.from('saved_trips').delete().eq('trip_id', id).eq('user_id', me!);
      if (error) { setError(error.message); return; }
      const mine = await listMyBoards(me!);
      if (mine.length) await supabase.from('board_items').delete().eq('trip_id', id).in('board_id', mine.map((b) => b.id));
      setSaved(false);
    } else {
      const { error } = await supabase.from('saved_trips').insert({ trip_id: id, user_id: me! });
      if (error) { setError(error.message); return; }
      // Le ♡ range aussi le voyage dans « Mes idées ».
      const ideas = await ensureIdeas(me!);
      const added = await addTripToBoard(ideas.id, id);
      if (added.error) setError(added.error);
      setSaved(true);
    }
  }

  // ---------- Positions en direct (jamais enregistrées) ----------
  type Stop = NonNullable<Trip['trip_stops']>[number];
  const [stopCoords, setStopCoords] = useState<Record<string, { lat: number; lng: number }>>({});
  const [actCoords, setActCoords] = useState<Record<string, { lat: number; lng: number } | null>>({});
  function stopOfDay(dayId: string | null | undefined): Stop | undefined {
    const list = (trip?.trip_stops ?? []).slice().sort((a, b) => a.position - b.position);
    return list.find((s) => s.id === days.find((d) => d.id === dayId)?.stop_id) ?? list[0];
  }
  async function stopPoint(stop: Stop | undefined) {
    if (!stop) return null;
    if (stop.lat != null && stop.lng != null) return { lat: stop.lat, lng: stop.lng };
    return stopCoords[stop.id] ?? (await liveCity(stop.label, stop.country_code));
  }
  // Un nom de lieu ou une adresse tapés à la main, autour de l'étape.
  async function locateText(text: string, stop: Stop | undefined): Promise<{ lat: number; lng: number; placeId?: string | null } | null> {
    const near = await stopPoint(stop);
    return (await livePlace({ name: text, address: /\d/.test(text) ? text : null }, { near, countryCode: stop?.country_code, city: stop?.label }))
      ?? (await liveCity(stop ? `${text}, ${stop.label}` : text, stop?.country_code, near));
  }
  // Ce qu'on sait d'un lieu, en texte : lieu enregistré, sinon indication de l'IA « Nom | adresse ».
  function placeText(a: Activity): { name: string; address: string | null; typed: boolean } | null {
    if (a.places) return { name: a.places.name, address: a.places.address ?? null, typed: true };
    if (a.place_hint && a.place_hint !== '-') {
      const [n, ad] = a.place_hint.split(' | ');
      return { name: n.trim(), address: ad?.trim() || null, typed: false };
    }
    return null;
  }
  useEffect(() => {
    let alive = true;
    (async () => {
      const list = (trip?.trip_stops ?? []);
      const sc: Record<string, { lat: number; lng: number }> = {};
      for (const s of list) { const p = await stopPoint(s); if (p) sc[s.id] = p; }
      if (alive) setStopCoords(sc);
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trip]);

  // Ajoute une activité à une journée. Le lieu est localisé ; s'il est introuvable, on ne l'enregistre pas.
  async function insertActivity(dayId: string, title: string, slot: Slot, placeText: string, notes: string | null): Promise<boolean> {
    setError(null);
    let placeId: string | null = null;
    if (placeText) {
      const stop = stopOfDay(dayId);
      const found = await locateText(placeText, stop);
      if (!found) { setError(`Lieu introuvable : précisez la ville ou l’adresse (« ${placeText} »).`); return false; }
      if (found.placeId) placeId = found.placeId; // lieu Google, enregistré par le serveur
      else {
        // Mapbox : on garde le texte saisi ; la position est recherchée à l'affichage.
        const { data: place, error: pe } = await supabase.from('places').insert({
          provider: 'user', name: placeText, country_code: stop?.country_code ?? null, created_by: me,
        }).select('id').single();
        if (pe) { setError(pe.message); return false; }
        placeId = place.id as string;
      }
    }
    const position = activities.filter((x) => x.day_id === dayId).length + 1;
    const { data, error } = await supabase.from('activities').insert({
      trip_id: id, day_id: dayId, slot, position, title, notes, origin: 'user', place_id: placeId,
    }).select(ACT_SELECT).single();
    if (error) { setError(error.message); return false; }
    const raw = data as unknown as Omit<Activity, 'places'> & { places: Activity['places'] | Activity['places'][] };
    const normalized: Activity = { ...raw, places: Array.isArray(raw.places) ? raw.places[0] ?? null : raw.places ?? null };
    setActivities((list) => [...list, normalized]);
    return true;
  }

  async function addActivity(dayId: string) {
    const title = newTitle.trim();
    if (!title) { setError('Donnez un nom à l’activité.'); return; }
    if (await insertActivity(dayId, title, newSlot, newPlace.trim(), null)) {
      setNewTitle(''); setNewPlace(''); setAddingDay(null);
    }
  }

  // Idée éditoriale ajoutée au jour choisi ; la note rappelle qu'elle est à vérifier.
  async function addIdea(city: string, idea: { title: string; slot: Slot; note: string }) {
    const dayId = ideaDay ?? days[0]?.id;
    if (!dayId) { setError('Ajoutez d’abord des dates ou une formule de jours.'); return; }
    await insertActivity(dayId, idea.title, idea.slot, `${idea.title}, ${city}`, `Idée FriendTrip (à vérifier) : ${idea.note}`);
  }

  // Points de la carte : tous les jours, ou un jour choisi. Un road trip affiche ses étapes.
  const slotRank = (s: Slot) => SLOTS.findIndex((x) => x.value === s);
  const dayRank = (dayId: string) => days.find((d) => d.id === dayId)?.day_index ?? 0;
  const stops = (trip?.trip_stops ?? []).slice().sort((a, b) => a.position - b.position);
  const isRoadTrip = (trip?.trip_stops?.length ?? 0) > 1;
  const currentDay = days.find((d) => d.id === (selectedDay ?? days[0]?.id)) ?? null;
  // Activités du jour, dans l'ordre affiché : matin, déjeuner, après-midi, dîner, soirée.
  const dayActs = activities
    .filter((a) => a.day_id === currentDay?.id)
    .sort((a, b) => slotRank(a.slot) - slotRank(b.slot) || a.position - b.position);
  // Le numéro d'une activité est le même sur la liste et sur la carte.
  const dayPoints: MapPoint[] = dayActs
    .map((a, i) => ({ a, n: i + 1 }))
    .filter(({ a }) => !!actCoords[a.id])
    .map(({ a, n }) => ({ key: a.id, lat: actCoords[a.id]!.lat, lng: actCoords[a.id]!.lng, label: `${a.title} — ${placeText(a)?.name ?? ''}`, n }));
  const stopPoints: MapPoint[] = stops
    .filter((s) => !!stopCoords[s.id])
    .map((s, i) => ({ key: s.id, lat: stopCoords[s.id].lat, lng: stopCoords[s.id].lng, label: s.label, n: i + 1 }));
  // Trajets du road trip : un segment par paire d'étapes, avec le moyen de transport choisi.
  const legs: Leg[] = stops.slice(0, -1).flatMap((s, i) => {
    const a = stopCoords[s.id]; const b = stopCoords[stops[i + 1].id];
    if (!a || !b) return [];
    const modes = s.transports_to_next?.length ? s.transports_to_next : s.transport_to_next ? [s.transport_to_next] : [];
    return [{ lat1: a.lat, lng1: a.lng, lat2: b.lat, lng2: b.lng, mode: modes[0] ?? null, modes }];
  });

  // Positions des lieux du jour affiché, demandées à Mapbox au moment de l'affichage.
  const dayKey = dayActs.map((a) => `${a.id}:${a.place_id ?? ''}:${a.place_hint ?? ''}`).join(',');
  useEffect(() => {
    let alive = true;
    (async () => {
      const stop = stopOfDay(currentDay?.id);
      const near = stop ? stopCoords[stop.id] ?? (await stopPoint(stop)) : null;
      const fresh = Date.now() - 30 * 86400000;
      await Promise.all(dayActs.map(async (a) => {
        if (a.id in actCoords) return;
        // Lieu Google déjà connu, position de moins de 30 jours : aucun appel.
        if (a.places?.lat != null && a.places?.lng != null && a.places.coords_at && Date.parse(a.places.coords_at) > fresh) {
          setActCoords((m) => ({ ...m, [a.id]: { lat: a.places!.lat as number, lng: a.places!.lng as number } }));
          return;
        }
        const t = placeText(a);
        if (!t) return;
        let p: { lat: number; lng: number; placeId?: string | null } | null = await livePlace({ name: t.name, address: t.address }, { near, countryCode: stop?.country_code, city: stop?.label });
        if (!p && t.typed) p = await liveCity(stop ? `${t.address ?? t.name}, ${stop.label}` : t.address ?? t.name, stop?.country_code, near);
        if (!alive) return;
        setActCoords((m) => ({ ...m, [a.id]: p ? { lat: p.lat, lng: p.lng } : null }));
        // Le propriétaire relie l'activité au lieu Google trouvé (identifiant conservé, pas de nouvelle recherche ensuite).
        if (p?.placeId && isOwner && a.place_id !== p.placeId && a.places?.provider !== 'google') {
          await supabase.from('activities').update({ place_id: p.placeId }).eq('id', a.id);
        }
      }));
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dayKey, stopCoords]);

  // Réordonner : on échange la place (moment de la journée et rang) avec la voisine.
  async function moveActivity(a: Activity, dir: -1 | 1) {
    const i = dayActs.findIndex((x) => x.id === a.id);
    const n = dayActs[i + dir];
    if (!n) return;
    setError(null);
    const [r1, r2] = await Promise.all([
      supabase.from('activities').update({ slot: n.slot, position: n.position }).eq('id', a.id),
      supabase.from('activities').update({ slot: a.slot, position: a.position }).eq('id', n.id),
    ]);
    if (r1.error || r2.error) { setError((r1.error ?? r2.error)!.message); return; }
    setActivities((list) => list.map((x) =>
      x.id === a.id ? { ...x, slot: n.slot, position: n.position } : x.id === n.id ? { ...x, slot: a.slot, position: a.position } : x));
  }

  // Ouvre l'appli de cartes sur le nom et l'adresse du lieu (recherche texte).
  function openInMaps(a: Activity, apple: boolean) {
    const t = placeText(a);
    if (!t) return;
    const city = stopOfDay(a.day_id)?.label;
    const text = [t.name, t.address ?? city].filter(Boolean).join(', ');
    Linking.openURL(mapsSearchUrl(text, apple));
  }

  // Ajoute plus tard une adresse à une activité sans lieu : elle apparaît alors sur la carte.
  // Prix réel payé par le groupe, saisi par le propriétaire après réservation.
  async function saveActual(a: Activity) {
    const amount = Number(priceText);
    if (!priceText || !Number.isFinite(amount) || amount < 0) { setError('Saisissez un montant en euros.'); return; }
    setError(null);
    const actual = { amount };
    const { error: ue } = await supabase.from('activities').update({ actual_cost: actual }).eq('id', a.id);
    if (ue) { setError(ue.message); return; }
    setActivities((list) => list.map((x) => (x.id === a.id ? { ...x, actual_cost: actual } : x)));
    setPriceFor(null);
    setPriceText('');
  }

  // Recommande l'activité à mes amis, avec le prix indicatif saisi (total du groupe + nombre de voyageurs).
  async function recommendActivity(a: Activity) {
    if (!me || !a.place_id) { setError('Localisez d’abord cette activité pour la recommander.'); return; }
    const amount = Number(recAmount);
    const price = recAmount && Number.isFinite(amount) && amount > 0
      ? { amount, unit: recUnit, group_size: travelersCount }
      : null;
    setError(null);
    const { error: re } = await supabase.from('recommendations').insert({
      author_id: me, place_id: a.place_id, source_trip_id: id,
      comment: recComment.trim() || null, visibility: 'friends', price,
    });
    if (re) { setError(re.message); return; }
    setRecFor(null);
    setRecAmount('');
    setRecComment('');
    setRecMsg('Recommandation publiée pour vos amis.');
  }

  // Confirme l'adresse d'une activité (seul le créateur du lieu peut le faire, côté serveur).
  async function confirmAddress(a: Activity) {
    if (!a.place_id) return;
    setError(null);
    const { data, error: ce } = await supabase.rpc('confirm_place', { p_place: a.place_id });
    if (ce) { setError(ce.message); return; }
    setActivities((list) => list.map((x) => (x.id === a.id && x.places ? { ...x, places: { ...x.places, verified_at: data as string } } : x)));
  }

  async function saveAddress(a: Activity) {
    const text = addrText.trim();
    if (!text) { setError('Saisissez une adresse ou un lieu.'); return; }
    setError(null);
    const stop = stopOfDay(a.day_id);
    // Pas de position trouvée (ex. « piscine » de l'hôtel, un Uber, un tuk-tuk) : on enregistre quand même, sans localisation.
    const geo = await locateText(text, stop);
    let newId = geo?.placeId ?? null;
    if (!newId) {
      const { data: place, error: pe } = await supabase.from('places').insert({
        provider: 'user', name: text, country_code: stop?.country_code ?? null, created_by: me,
      }).select('id').single();
      if (pe) { setError(pe.message); return; }
      newId = place.id as string;
    }
    const { error: ue } = await supabase.from('activities').update({ place_id: newId }).eq('id', a.id);
    if (ue) { setError(ue.message); return; }
    setActivities((list) => list.map((x) => (x.id === a.id ? { ...x, place_id: newId, places: { name: text, lat: null, lng: null } } : x)));
    if (geo) setActCoords((m) => ({ ...m, [a.id]: { lat: geo.lat, lng: geo.lng } }));
    setAddrFor(null); setAddrText('');
  }

  async function removeActivity(activityId: string) {
    setError(null);
    const { error } = await supabase.from('activities').delete().eq('id', activityId);
    if (error) setError(error.message);
    else setActivities((list) => list.filter((x) => x.id !== activityId));
  }

  // Programme proposé par l'IA (serveur) : suggestions à vérifier, jamais présentées comme certaines.
  // Cherche l'adresse des activités qui n'en ont pas, autour de l'étape du jour (Mapbox).
  // Les lieux trouvés restent « à vérifier » ; ceux qu'on ne trouve pas gardent le bouton d'ajout manuel.
  const [locating, setLocating] = useState(false);
  const [locateMsg, setLocateMsg] = useState<string | null>(null);
  async function locateAll(list: Activity[] = activities, dayList: Day[] = days) {
    if (!me || locating || !trip) return;
    let todo = list.filter((x) => !x.place_id && x.place_hint !== '-');
    if (!todo.length) return;
    setLocating(true); setLocateMsg(null);
    // 1. L'IA donne le nom officiel et l'adresse des lieux qui n'en ont pas encore.
    if (todo.some((x) => !x.place_hint && x.origin !== 'user')) {
      await supabase.functions.invoke('generate-itinerary', { body: { trip_id: id, action: 'places' } }).catch(() => null);
      const { data } = await supabase.from('activities').select('id, place_hint').eq('trip_id', id);
      const hints = new Map(((data ?? []) as { id: string; place_hint: string | null }[]).map((r) => [r.id, r.place_hint]));
      todo = todo.map((x) => ({ ...x, place_hint: hints.get(x.id) ?? x.place_hint })).filter((x) => x.place_hint !== '-');
    }
    // 2. Mapbox localise chaque lieu autour de l'étape du jour.
    // On enregistre le nom et l'adresse en texte (ceux de l'IA) ; la position, elle, n'est jamais stockée.
    const stopList = (trip.trip_stops ?? []).slice().sort((a, b) => a.position - b.position);
    let found = 0;
    for (const a of todo) {
      const day = dayList.find((d) => d.id === a.day_id);
      const stop = stopList.find((s) => s.id === day?.stop_id) ?? stopList[0];
      const near = await stopPoint(stop);
      const [hintName, hintAddress] = (a.place_hint ?? '').split(' | ');
      const name = hintName?.trim() || a.title;
      const p = await livePlace({ name, address: hintAddress?.trim() || null },
        { near, countryCode: stop?.country_code, city: stop?.label });
      if (!p) continue;
      setActCoords((m) => ({ ...m, [a.id]: { lat: p.lat, lng: p.lng } }));
      if (p.placeId) {
        const { error: ge } = await supabase.from('activities').update({ place_id: p.placeId }).eq('id', a.id);
        if (!ge) found++;
        continue;
      }
      const { data: place, error: pe } = await supabase.from('places').insert({
        provider: 'user', name, address: hintAddress?.trim() || null,
        country_code: stop?.country_code ?? null, created_by: me,
      }).select('id').single();
      if (pe || !place) continue;
      const { error: ue } = await supabase.from('activities').update({ place_id: place.id }).eq('id', a.id);
      if (!ue) found++;
    }
    setLocating(false);
    const skipped = list.filter((x) => !x.place_id).length - todo.length;
    setLocateMsg(`${found} adresse${found > 1 ? 's' : ''} trouvée${found > 1 ? 's' : ''} sur ${todo.length} lieu${todo.length > 1 ? 'x' : ''} précis — à vérifier avant de partir.`
      + (skipped > 0 ? ` ${skipped} activité${skipped > 1 ? 's' : ''} sans lieu précis (temps libre, balade…).` : '')
      + (found < todo.length ? ' Pour les autres, ajoutez l’adresse à la main.' : ''));
    await load();
  }

  // Programme IA par morceaux de 3 journées : chaque morceau s'affiche dès qu'il est prêt.
  const [genMsg, setGenMsg] = useState<string | null>(null);
  async function generateProgram() {
    if (generating) return;
    setGenerating(true); setError(null);
    setGenMsg('Préparation des premières journées…');
    const r = await runProgram(id, async ({ done, remaining }) => {
      await load();
      setGenMsg(remaining > 0
        ? `Jours ${done[0]} à ${done[done.length - 1]} prêts. Encore ${remaining} jour${remaining > 1 ? 's' : ''} à préparer…`
        : null);
    });
    setGenerating(false); setGenMsg(null);
    if (r.error) setError(r.inserted ? `${r.error} Les journées déjà prêtes sont gardées : relancez pour compléter.` : r.error);
    await load();
    if (r.inserted) setAutoLocate(true);
  }
  // Après un programme IA : recherche des adresses une fois les activités rechargées.
  const [autoLocate, setAutoLocate] = useState(false);
  // Voyage tout juste créé avec un programme IA : on cherche les adresses une fois, automatiquement.
  const [newHandled, setNewHandled] = useState(false);
  useEffect(() => {
    if (!FUTURE_TRIPS || !nouveau || newHandled || state !== 'ok' || !isOwner) return;
    setNewHandled(true);
    // Voyage tout juste créé : le programme IA démarre ici, journée après journée.
    if (!activities.length && days.length) generateProgram();
    else if (activities.some((x) => !x.place_id && x.place_hint !== '-')) setAutoLocate(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nouveau, newHandled, state, isOwner, activities, days]);
  useEffect(() => {
    if (!autoLocate || !activities.length) return;
    setAutoLocate(false);
    locateAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoLocate, activities]);

  // « OK pour ce voyage » : le voyage est validé (plus un brouillon) et on revient à Mes voyages.
  async function finish() {
    if (trip?.status === 'draft') await supabase.from('trips').update({ status: 'planned' }).eq('id', id);
    router.replace('/trips');
  }

  const [askDelete, setAskDelete] = useState(false);
  const [askPhoto, setAskPhoto] = useState<number | null>(null);

  async function removeConfirmed() {
    setAskDelete(false);
    const { error } = await supabase.from('trips').delete().eq('id', id);
    if (error) setError(error.message); else router.replace('/trips');
  }

  if (state === 'denied') {
    return (
      <Screen header={<BackHeader />}>
        <EmptyState icon="lock-closed-outline" title="Voyage indisponible" text="Ce voyage n’existe pas ou n’est pas partagé avec vous." />
      </Screen>
    );
  }
  if (!trip) return <Screen header={<BackHeader />}><Text style={type.small}>Chargement…</Text></Screen>;


  return (
    <Screen header={<BackHeader title={trip.title} fallback="/trips" />}>
      <TripGallery trip={trip} photos={photos} radius={24} onPressPhoto={(k) => setViewer({ list: photos, start: k })} overlay={
        <Shade style={{ paddingHorizontal: space.lg, paddingBottom: space.md }}>
          <Text style={{ color: '#FFFFFF', fontFamily: fonts.display, fontSize: 26 }}>{trip.title}</Text>
          <Text style={{ color: '#FFFFFF', fontFamily: fonts.medium, fontSize: 13 }}>{trip.start_date || trip.end_date ? formatDateRange(trip.start_date, trip.end_date) : (trip.date_flexibility ?? 'Dates à définir')}{trip.kind === 'past' ? ' · voyage réalisé' : ''}</Text>
        </Shade>} />
      {isOwner ? (
        <View style={{ marginTop: space.sm, marginBottom: space.lg }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Chip label={photoBusy ?? (photos.length ? '📷 Ajouter des photos' : '📷 Ajouter mes photos du voyage')} onPress={photoBusy ? () => {} : addTripPhotos} />
            {photos.length ? (
              <Chip label={trip.hide_scene ? 'Remettre l’image FriendTrip' : 'Retirer l’image FriendTrip'} onPress={toggleScene} />
            ) : null}
          </View>
          <Text style={[type.small, { marginTop: 6 }]}>
            {photoMsg ?? (photos.length
              ? 'Faites glisser l’image pour voir vos photos. Touchez une photo puis « Mettre en premier » pour choisir celle que vos amis verront d’abord.'
              : 'Choisissez toutes vos photos d’un coup : elles se rangent sous la bonne adresse et défilent sur votre voyage dans le fil de vos amis.')}
          </Text>
        </View>
      ) : <View style={{ height: space.lg }} />}

      {isOwner && needsReview(trip) && (FUTURE_TRIPS || activities.length > 0) ? <ReviewPrompt trips={[trip]} /> : null}
      {trip.reviewed_at ? (
        <Card>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={type.label}>{isOwner ? 'Mon avis' : 'Avis du voyageur'}</Text>
            {trip.rating ? <Stars value={trip.rating} size={18} label="Note du voyage" /> : null}
          </View>
          {trip.review ? <Text style={[type.body, { marginTop: space.xs }]}>{trip.review}</Text> : null}
          {trip.pros ? <Text style={[type.body, { marginTop: space.xs }]}><Text style={{ fontFamily: fonts.bold, color: '#0B6B4F' }}>+ </Text>{trip.pros}</Text> : null}
          {trip.cons ? <Text style={[type.body, { marginTop: 4 }]}><Text style={{ fontFamily: fonts.bold, color: '#A12A1A' }}>− </Text>{trip.cons}</Text> : null}
          {avis && isOwner ? <Text accessibilityLiveRegion="polite" style={[type.small, { marginTop: space.xs, color: colors.lagoonInk }]}>Merci ! Votre avis est enregistré ; les lieux recommandés sont visibles par vos amis.</Text> : null}
          {isOwner ? <Button label="Modifier mon avis" icon="star-outline" variant="ghost" small style={{ alignSelf: 'flex-start' }}
            onPress={() => router.push({ pathname: '/trip/avis', params: { id } })} /> : null}
        </Card>
      ) : null}

      {repris && isOwner ? (
        <Card style={{ backgroundColor: '#FFF1D6' }}>
          <View style={{ flexDirection: 'row', gap: space.md, alignItems: 'center' }}>
            <Image source={MASCOT.carte} style={{ width: 72, height: 72 }} contentFit="contain" />
            <View style={{ flex: 1 }}>
              <Text style={type.strong}>Voici votre version ✨</Text>
              <Text style={[type.small, { marginTop: 2 }]}>Les adresses sont déjà là. Touchez le crayon de chacune pour donner votre avis, et ajoutez vos photos ou les adresses oubliées.</Text>
            </View>
          </View>
        </Card>
      ) : null}

      {!isOwner && trip.owner ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: space.md }}>
          <Avatar path={trip.owner.avatar_path} name={trip.owner.display_name} size={32} />
          <Text style={[type.label, { marginLeft: space.sm, marginRight: 4 }]}>{trip.owner.display_name}</Text>
          {trip.owner.is_creator ? <Certified size={16} /> : null}
        </View>
      ) : null}

      {me ? (
        <TripCompanions trip={{ id: trip.id, source_trip_id: (trip as unknown as { source_trip_id?: string | null }).source_trip_id ?? null }}
          me={me} isOwner={isOwner} ownerName={trip.owner?.display_name ?? 'Votre ami'}
          onVersions={(v) => { otherViews(v).then(setViews).catch(() => null); }} />
      ) : null}

      <Card>
        <Text style={type.label}>Itinéraire</Text>
        {stops.map((s, i) => (
          <Text key={s.id} style={type.body}>{i + 1}. {s.label}</Text>
        ))}
        {continents.length ? (
          <Text style={[type.small, { marginTop: space.sm }]}>{continents.map((c) => t.continents[c]).join(' · ')}</Text>
        ) : null}
      </Card>

      {activities.length ? (() => {
        const real = activities.reduce((sum, a) => sum + (a.actual_cost?.amount ?? 0), 0);
        const realCount = activities.filter((a) => a.actual_cost).length;
        const planned = activities.reduce((sum, a) => (a.actual_cost ? sum : sum + estimateOf(a)), 0);
        if (real <= 0 && planned <= 0) return null;
        return (
          <Card>
            <Text style={type.label}>Bilan du budget</Text>
            <Text style={[type.small, { marginTop: 2 }]}>Réel saisi : {fmtEur(real)} ({realCount} activité{realCount > 1 ? 's' : ''} renseignée{realCount > 1 ? 's' : ''})</Text>
            {FUTURE_TRIPS ? <Text style={[type.small, { marginTop: 2 }]}>Prévu sur les autres activités (estimations à vérifier) : {fmtEur(planned)}</Text> : null}
            <Text style={[type.small, { marginTop: 2 }]}>Par personne ({travelersCount} voyageur{travelersCount > 1 ? 's' : ''}) : {fmtEur(real / travelersCount)} réel</Text>
          </Card>
        );
      })() : null}
      {FUTURE_TRIPS ? <Card>
        <Text style={type.label}>Idées pour ce voyage</Text>
        <Text style={[type.small, { marginTop: 2 }]}>Classées selon vos envies. Prix et horaires à confirmer sur le site du lieu.</Text>
        {stops.map((s) => {
          const found = ideasFor(s.label, trip.preferences?.interests ?? []);
          if (!found) return (
            <Text key={s.id} style={[type.small, { marginTop: space.md }]}>Pas encore d’idées pour {s.label}.</Text>
          );
          return (
            <View key={s.id} style={{ marginTop: space.md }}>
              <Text style={[type.label, { color: colors.coralInk }]}>{found.city}</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 }}>
                <Chip label="Voir sur Booking.com" onPress={() => Linking.openURL(`https://www.booking.com/searchresults.html?ss=${encodeURIComponent(found.city)}`)} />
                <Chip label="Voir sur GetYourGuide" onPress={() => Linking.openURL(`https://www.getyourguide.fr/s/?q=${encodeURIComponent(found.city)}`)} />
              </View>
              <Text style={[type.small, { marginTop: 4 }]}>
                Liens vers les sites partenaires : FriendTrip ne réserve pas. Disponibilités et prix sont à vérifier sur le site choisi.
              </Text>
              {found.ideas.slice(0, 4).map((idea) => (
                <View key={idea.title} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 }}>
                  <View style={{ flex: 1, paddingRight: 8 }}>
                    <Text style={type.body}>• {idea.title}</Text>
                    <Text style={type.small}>{idea.note}</Text>
                  </View>
                  {isOwner && days.length ? (
                    <Button label="Ajouter" variant="secondary" small onPress={() => addIdea(found.city, idea)} />
                  ) : null}
                </View>
              ))}
            </View>
          );
        })}
        {isOwner && days.length ? (
          <>
            <Text style={[type.small, { marginTop: space.md }]}>Ajouter au jour :</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 }}>
              {days.map((d) => (
                <Chip key={d.id} label={`Jour ${d.day_index}`} selected={(ideaDay ?? days[0].id) === d.id} onPress={() => setIdeaDay(d.id)} />
              ))}
            </View>
          </>
        ) : null}
      </Card> : null}

      {raconter && isOwner && !FUTURE_TRIPS && !activities.length ? (
        <Card>
          <Text style={type.h2}>Votre voyage est créé ✨</Text>
          <Text style={[type.body, { marginTop: 4 }]}>Le plus simple : racontez-le à l’IA, à l’écrit ou à voix haute. Elle retrouve vos adresses et votre avis, vous vérifiez, puis vous ajoutez à la main ce qui manque.</Text>
          <Button label="Raconter mon voyage à l’IA" icon="sparkles-outline" style={{ marginTop: space.md }}
            onPress={() => router.push({ pathname: '/trip/raconter-ia', params: { trip: id } })} />
        </Card>
      ) : null}
      {raconter && isOwner && !FUTURE_TRIPS && activities.length ? (
        <Card>
          <Text style={type.h2}>Votre voyage est en ligne ✨</Text>
          <Text style={[type.body, { marginTop: 4 }]}>
            {Number(ajoutees) > 0 ? `${ajoutees} adresse${Number(ajoutees) > 1 ? 's' : ''} rangée${Number(ajoutees) > 1 ? 's' : ''} jour par jour. ` : ''}
            Maintenant, le plus agréable : passez vos adresses une par une et dites simplement ce que vous en avez pensé.
          </Text>
          <Button label="🎙️ Donner mon avis à l’oral" style={{ marginTop: space.md }}
            onPress={() => router.push({ pathname: '/trip/avis-oral', params: { trip: id } })} />
        </Card>
      ) : null}


      <Card>
        <Text style={type.label}>{FUTURE_TRIPS ? 'Jours et carte' : 'Jour par jour'}</Text>
        {days.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: space.sm }}>
            {days.map((d) => (
              <Chip key={d.id} label={`Jour ${d.day_index}`} selected={currentDay?.id === d.id} onPress={() => setSelectedDay(d.id)} />
            ))}
          </View>
        ) : null}
        {isRoadTrip ? (
          <Button label="🗺️ Voir tout le road trip" variant="secondary" onPress={() => setShowRoad(true)} />
        ) : null}
        <View style={{ marginTop: space.sm }}>
          <TripMap
            points={dayPoints}
            emptyText="Ajoutez un lieu (ville ou adresse) à une activité : il apparaîtra ici sur la carte."
          />
        </View>
      </Card>

      <Card>
        <Text style={type.label}>{currentDay ? `Jour ${currentDay.day_index}${stops.find((s) => s.id === currentDay.stop_id) ? ` — ${stops.find((s) => s.id === currentDay.stop_id)!.label}` : ''}` : 'Programme'}</Text>
        {FUTURE_TRIPS && isOwner && (generating || days.some((d) => !activities.some((a) => a.day_id === d.id))) ? (
          <View style={{ gap: space.sm, marginTop: space.sm, marginBottom: space.md }}>
            <Button
              label={generating ? 'Programme en préparation…' : activities.length ? `Compléter le programme (${days.filter((d) => !activities.some((a) => a.day_id === d.id)).length} jour(s) vide(s))` : 'Proposer un programme avec l’IA'}
              loading={generating} onPress={generateProgram} variant={activities.length ? 'secondary' : 'primary'} />
            {genMsg ? <Text accessibilityLiveRegion="polite" style={[type.small, { color: colors.ink }]}>{genMsg}</Text> : null}
            <Text style={type.small}>Propositions à vérifier : horaires, disponibilités et prix ne sont pas garantis.</Text>
          </View>
        ) : null}
        {FUTURE_TRIPS && isOwner && activities.some((x) => !x.place_id && x.place_hint !== '-') ? (
          <Button label={locating ? 'Recherche des adresses…' : `Trouver les adresses (${activities.filter((x) => !x.place_id && x.place_hint !== '-').length})`}
            icon="location-outline" variant="secondary" small loading={locating} onPress={() => locateAll()} style={{ marginTop: space.sm }}
            accessibilityHint="Cherche sur la carte l’adresse des activités qui n’en ont pas" />
        ) : null}
        {locateMsg ? <Text style={[type.small, { marginTop: space.xs }]}>{locateMsg}</Text> : null}
        {error ? <ErrorText>{error}</ErrorText> : null}
        {recMsg ? <Text style={[type.small, { marginTop: space.sm }]}>{recMsg}</Text> : null}
        {currentDay && !FUTURE_TRIPS ? (
          <View style={{ marginTop: space.xs }}>
            {dayActs.length ? dayActs.map((x, i) => (
              <AddressCard key={x.id} a={x} n={i + 1} city={stops.find((s) => s.id === currentDay.stop_id)?.label ?? stops[0]?.label ?? null}
                photos={photos.filter((ph) => ph.activity_id === x.id)}
                others={viewsFor(views, x)}
                onPhoto={(k) => setViewer({ list: photos.filter((ph) => ph.activity_id === x.id), start: k })}
                onAddPhotos={isOwner && !photoBusy && photos.filter((ph) => ph.activity_id === x.id).length < MAX_PHOTOS_PER_ADDRESS ? () => addAddressPhotos(x.id) : undefined}
                onEdit={isOwner ? () => router.push({ pathname: '/trip/adresse', params: { trip: id, act: x.id } }) : undefined}
                onUp={isOwner ? (i > 0 ? () => moveActivity(x, -1) : null) : undefined}
                onDown={isOwner ? (i < dayActs.length - 1 ? () => moveActivity(x, 1) : null) : undefined} />
            )) : (
              <Text style={[type.small, { marginTop: 4 }]}>{isOwner ? 'Aucune adresse pour ce jour. Où avez-vous dormi, mangé, qu’avez-vous visité ?' : 'Aucune adresse pour ce jour.'}</Text>
            )}
            {isOwner ? (
              <Button label="Ajouter une adresse" icon="add" onPress={() => router.push({ pathname: '/trip/adresse', params: { trip: id, day: currentDay.id } })}
                style={{ marginTop: space.md }} accessibilityHint="Hôtel, restaurant, activité… avec votre note et votre avis" />
            ) : null}
            {isOwner && dayActs.length ? (
              <Button label="Donner mon avis à l’oral" icon="mic-outline" variant="outline" onPress={() => router.push({ pathname: '/trip/avis-oral', params: { trip: id } })}
                accessibilityHint="Passez vos adresses une par une et dites ce que vous en avez pensé" />
            ) : null}
            {isOwner ? (
              <Button label="Raconter à l’IA" icon="sparkles-outline" variant="outline" onPress={() => router.push({ pathname: '/trip/raconter-ia', params: { trip: id } })}
                accessibilityHint="Écrivez ou dictez votre voyage : l’IA retrouve les lieux cités" />
            ) : null}
          </View>
        ) : currentDay ? (
          <View style={{ marginTop: space.sm }}>
            {dayActs.length ? dayActs.map((x, i) => (
              <View key={x.id} style={{ paddingVertical: space.sm, borderTopWidth: 1, borderTopColor: colors.line }}>
                <Text style={[type.small, { fontFamily: fonts.bold }]}>{SLOTS.find((s) => s.value === x.slot)?.label}</Text>
                <Text style={[type.body, { marginTop: 2 }]}>{i + 1}. {x.title}{x.places?.name ? ` — ${x.places.name}` : ''}</Text>
                {x.done === false ? <Text style={type.small}>Pas fait finalement</Text> : null}
                {x.rating ? <View style={{ marginTop: 2 }}><Stars value={x.rating} size={14} label={`Note de ${x.title}`} /></View> : null}
                {x.review ? <Text style={[type.small, { marginTop: 2, color: colors.ink }]}>« {x.review} »</Text> : null}
                {x.recommendation?.author ? (
                  x.recommendation.source_trip_id ? (
                    <Pressable accessibilityRole="link" onPress={() => router.push(`/trip/${x.recommendation!.source_trip_id}`)} style={{ minHeight: HIT, justifyContent: 'center' }}>
                      <Text style={[type.small, { color: colors.primary }]}>Recommandé par {x.recommendation.author.display_name} · voir le voyage</Text>
                    </Pressable>
                  ) : (
                    <Text style={[type.small, { marginTop: 2 }]}>Recommandé par {x.recommendation.author.display_name}</Text>
                  )
                ) : x.origin === 'friend' && x.notes ? (
                  <Text style={[type.small, { marginTop: 2 }]}>{x.notes}</Text>
                ) : null}
                {x.places ? (
                  <View style={{ marginTop: 4 }}>
                    {x.places.address ? <Text style={type.small}>{x.places.address}</Text> : null}
                    {actCoords[x.id] === null ? <Text style={type.small}>Position introuvable sur la carte pour le moment.</Text> : null}
                    <View style={{ flexDirection: 'row', gap: space.sm }}>
                      <Button label="Google Maps" variant="ghost" small onPress={() => openInMaps(x, false)} />
                      <Button label="Apple Maps" variant="ghost" small onPress={() => openInMaps(x, true)} />
                    </View>
                  </View>
                ) : isOwner ? (
                  <View style={{ marginTop: 4 }}>
                    <Text style={type.small}>Pas encore sur la carte : ajoutez une adresse pour la localiser.</Text>
                    {addrFor === x.id ? (
                      <View style={{ marginTop: space.sm }}>
                        <Field label="Adresse ou lieu" value={addrText} onChangeText={setAddrText} placeholder="Piazza del Colosseo, Rome" />
                        <Button label="Localiser" onPress={() => saveAddress(x)} />
                        <Button label="Annuler" variant="ghost" onPress={() => { setAddrFor(null); setAddrText(''); }} />
                      </View>
                    ) : (
                      <Button label="Ajouter une adresse" variant="ghost" small onPress={() => { setAddrFor(x.id); setAddrText(''); setError(null); }} />
                    )}
                  </View>
                ) : null}
                {isOwner ? (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: 4 }}>
                    <Button label="Monter" variant="ghost" small onPress={() => moveActivity(x, -1)} disabled={i === 0} />
                    <Button label="Descendre" variant="ghost" small onPress={() => moveActivity(x, 1)} disabled={i === dayActs.length - 1} />
                    <Button label="Supprimer" variant="ghost" small onPress={() => removeActivity(x.id)} />
                  </View>
                ) : null}
                {isOwner && x.place_id && x.places && x.places.provider !== 'google' && x.places.created_by === me ? (
                  x.places.verified_at ? (
                    <Text style={[type.small, { marginTop: 4 }]}>Adresse confirmée</Text>
                  ) : (
                    <Button label="Confirmer l'adresse" variant="ghost" small onPress={() => confirmAddress(x)} />
                  )
                ) : null}
                {x.actual_cost ? <Text style={[type.small, { marginTop: 4 }]}>Prix payé : {fmtEur(x.actual_cost.amount)} (groupe)</Text> : null}
                {isOwner ? (
                  <View style={{ marginTop: space.sm }}>
                    {priceFor === x.id ? (
                      <View>
                        <Field label="Prix réel payé pour le groupe (€)" value={priceText} onChangeText={(v) => setPriceText(v.replace(/[^\d]/g, ''))} keyboardType="number-pad" />
                        <Button label="Enregistrer le prix" onPress={() => saveActual(x)} />
                        <Button label="Annuler" variant="ghost" onPress={() => { setPriceFor(null); setPriceText(''); }} />
                      </View>
                    ) : (
                      <Button label={x.actual_cost ? 'Modifier le prix payé' : 'Saisir le prix payé'} variant="ghost" small onPress={() => { setPriceFor(x.id); setPriceText(x.actual_cost ? String(x.actual_cost.amount) : ''); setError(null); }} />
                    )}
                    {x.place_id ? (
                      recFor === x.id ? (
                        <View>
                          <Field label="Prix pour votre groupe (€, facultatif)" value={recAmount} onChangeText={(v) => setRecAmount(v.replace(/[^\d]/g, ''))} keyboardType="number-pad" />
                          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: space.sm }}>
                            <Chip label="Par nuit" selected={recUnit === 'night'} onPress={() => setRecUnit('night')} />
                            <Chip label="Au total" selected={recUnit === 'total'} onPress={() => setRecUnit('total')} />
                          </View>
                          <Field label="Commentaire (facultatif)" value={recComment} onChangeText={setRecComment} />
                          <Button label="Publier la recommandation" onPress={() => recommendActivity(x)} />
                          <Button label="Annuler" variant="ghost" onPress={() => setRecFor(null)} />
                        </View>
                      ) : (
                        <Button label="Recommander à mes amis" variant="ghost" small onPress={() => { setRecFor(x.id); setRecMsg(null); setError(null); }} />
                      )
                    ) : null}
                  </View>
                ) : null}
              </View>
            )) : <Text style={[type.small, { marginTop: 4 }]}>Aucune activité pour ce jour.</Text>}

            {isOwner && addingDay !== currentDay.id ? (
              <Button label="Ajouter une activité" icon="add" variant="secondary" small onPress={() => { setAddingDay(currentDay.id); setNewTitle(''); setError(null); }} />
            ) : null}
            {isOwner && addingDay === currentDay.id ? (
              <View style={{ marginTop: space.sm }}>
                <Field label="Activité" value={newTitle} onChangeText={setNewTitle} placeholder="Visite du Colisée" />
                <Field label="Lieu (ville ou adresse, facultatif)" hint="Sert à placer l’activité sur la carte" value={newPlace} onChangeText={setNewPlace} placeholder="Piazza del Colosseo, Rome" />
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: space.sm }}>
                  {SLOTS.map((s) => (
                    <Chip key={s.value} label={s.label} selected={newSlot === s.value} onPress={() => setNewSlot(s.value)} />
                  ))}
                </View>
                <Button label="Ajouter" onPress={() => addActivity(currentDay.id)} />
                <Button label="Annuler" variant="ghost" onPress={() => setAddingDay(null)} />
              </View>
            ) : null}
          </View>
        ) : <Text style={type.small}>Les journées apparaîtront une fois les dates fixées.</Text>}
      </Card>

      <Modal visible={showRoad} animationType="slide" onRequestClose={() => setShowRoad(false)}>
        <View style={{ flex: 1, padding: space.lg, paddingTop: 56, backgroundColor: colors.bg }}>
          <Button label="Fermer" variant="secondary" onPress={() => setShowRoad(false)} />
          <Text style={[type.h2, { marginVertical: space.md }]}>Tout le road trip</Text>
          <TripMap points={stopPoints} legs={legs} height={520} emptyText="Ajoutez des villes à vos étapes pour voir le trajet." />
          <View style={{ marginTop: space.md, gap: 6 }}>
            {legs.map((l, i) => (
              <Text key={i} style={type.small}>
                Étape {i + 1} → {i + 2} : {l.modes?.length ? l.modes.map((m) => `${MODE_STYLE[m]?.emoji ?? ''} ${MODE_STYLE[m]?.label ?? m}`).join(' puis ') : 'moyen non précisé'}
              </Text>
            ))}
          </View>
        </View>
      </Modal>

      {isOwner ? (
        <>
          {FUTURE_TRIPS ? <Button label="Modifier avec l’assistant" variant="secondary" onPress={() => router.push({ pathname: '/trip/chat', params: { id } })} /> : null}
          <VisibilityPicker value={trip.visibility} onChange={setVisibility} />
          <ErrorText>{error}</ErrorText>
          <Button label="OK pour ce voyage ✓" onPress={finish} style={{ marginTop: space.md }}
            accessibilityHint="Enregistre le voyage et revient à Mes voyages. Vous pourrez encore le modifier." />
          <Button label="Supprimer le voyage" variant="danger" onPress={() => setAskDelete(true)} />
          <Modal visible={askDelete} transparent animationType="fade" statusBarTranslucent onRequestClose={() => setAskDelete(false)}>
            <View style={{ flex: 1, backgroundColor: 'rgba(20,33,61,0.45)', alignItems: 'center', justifyContent: 'center', padding: space.lg }}>
              <View accessibilityRole="alert" style={{ backgroundColor: colors.card, borderRadius: radius.lg, padding: space.lg, alignItems: 'center', width: '100%', maxWidth: 360 }}>
                <Image source={MASCOT.salut} style={{ width: 110, height: 110 }} contentFit="contain" accessibilityLabel={MASCOT_NAME} />
                <Text style={{ fontFamily: fonts.bold, fontSize: 18, color: colors.ink, textAlign: 'center', marginTop: space.sm }}>
                  Tu es sûr de vouloir supprimer ce voyage ?
                </Text>
                <Text style={[type.small, { textAlign: 'center', marginTop: space.sm }]}>
                  C’est définitif : les récits, photos et adresses de ce voyage seront effacés.
                </Text>
                <Button label="Oui, supprimer" variant="danger" onPress={removeConfirmed} style={{ marginTop: space.lg, alignSelf: 'stretch' }} />
                <Pressable accessibilityRole="button" onPress={() => setAskDelete(false)} hitSlop={8} style={{ minHeight: 44, justifyContent: 'center', marginTop: space.sm }}>
                  <Text style={{ fontFamily: fonts.semibold, fontSize: 15, color: colors.lagoonDark }}>Non, garder le voyage</Text>
                </Pressable>
              </View>
            </View>
          </Modal>
        </>
      ) : (
        <>
          <ErrorText>{error}</ErrorText>
          <Button label={saved ? '❤️ Enregistré' : '♡ Enregistrer ce voyage'} variant={saved ? 'secondary' : 'primary'} onPress={toggleSave} />
        </>
      )}
      <PhotoViewer photos={viewer?.list ?? []} start={viewer?.start ?? null} onClose={() => setViewer(null)}
        onMakeFirst={isOwner ? (k) => { const ph = viewer?.list[k]; if (ph) photoFirst(ph.id); } : undefined}
        onDelete={isOwner ? deletePhotoAt : undefined} />
      <Modal visible={askPhoto != null} transparent animationType="fade" statusBarTranslucent onRequestClose={() => setAskPhoto(null)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(20,33,61,0.45)', alignItems: 'center', justifyContent: 'center', padding: space.lg }}>
          <View accessibilityRole="alert" style={{ backgroundColor: colors.card, borderRadius: radius.lg, padding: space.lg, alignItems: 'center', width: '100%', maxWidth: 360 }}>
            <Image source={MASCOT.salut} style={{ width: 110, height: 110 }} contentFit="contain" accessibilityLabel={MASCOT_NAME} />
            <Text style={{ fontFamily: fonts.bold, fontSize: 18, color: colors.ink, textAlign: 'center', marginTop: space.sm }}>
              Tu es sûr de vouloir supprimer cette photo ?
            </Text>
            <Button label="Oui, supprimer" variant="danger" onPress={() => { const k = askPhoto; setAskPhoto(null); if (k != null) performPhotoDelete(k); }} style={{ marginTop: space.lg, alignSelf: 'stretch' }} />
            <Pressable accessibilityRole="button" onPress={() => setAskPhoto(null)} hitSlop={8} style={{ minHeight: 44, justifyContent: 'center', marginTop: space.sm }}>
              <Text style={{ fontFamily: fonts.semibold, fontSize: 15, color: colors.lagoonDark }}>Non, garder la photo</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </Screen>
  );
}

/** Avis des autres versions pour une adresse (par lieu, sinon par nom), sans doublon. */
function viewsFor(map: Map<string, OtherView[]>, a: { place_id?: string | null; title: string; places?: { name?: string | null } | null }) {
  if (!map.size) return undefined;
  const all = [...(map.get(addressKey(a)) ?? []), ...(map.get(addressKey({ title: a.title, places: a.places })) ?? [])];
  const seen = new Set<string>();
  return all.filter((o) => (seen.has(o.tripId) ? false : (seen.add(o.tripId), true)));
}
