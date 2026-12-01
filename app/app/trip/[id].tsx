import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Linking, Platform, Text, View } from 'react-native';
import { BackHeader } from '@/components/Header';
import { Scene, Shade } from '@/components/Scene';
import { TRIP_SELECT, tripScene } from '@/components/TripCard';
import { TripMap, type MapPoint } from '@/components/TripMap';
import { ideasFor } from '@/lib/ideas';
import { Avatar, Button, Card, Certified, Chip, EmptyState, ErrorText, Field, Screen, VisibilityPicker } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { formatDateRange, t } from '@/lib/i18n';
import { geocode } from '@/lib/mapbox';
import { addTripToBoard, ensureIdeas, listMyBoards } from '@/lib/boards';
import { supabase } from '@/lib/supabase';
import { colors, fonts, space, type } from '@/lib/theme';
import type { Continent, Trip, Visibility } from '@/lib/types';

interface Day { id: string; day_index: number; date: string | null; title: string | null; stop_id: string | null }
type Slot = 'morning' | 'lunch' | 'afternoon' | 'dinner' | 'evening';
interface Activity {
  id: string; day_id: string; slot: Slot; position: number; title: string;
  places?: { name: string; lat: number | null; lng: number | null } | null;
}

const SLOTS: { value: Slot; label: string }[] = [
  { value: 'morning', label: 'Matin' },
  { value: 'lunch', label: 'Déjeuner' },
  { value: 'afternoon', label: 'Après-midi' },
  { value: 'dinner', label: 'Dîner' },
  { value: 'evening', label: 'Soirée' },
];

export default function TripDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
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
  const [mapDay, setMapDay] = useState<string>('all');
  const [ideaDay, setIdeaDay] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);

  const me = session?.user.id;
  const isOwner = trip?.owner_id === me;

  const load = useCallback(async () => {
    // La base ne renvoie le voyage QUE si on a le droit de le voir.
    const { data } = await supabase.from('trips').select(TRIP_SELECT).eq('id', id).maybeSingle();
    if (!data) { setState('denied'); return; }
    setTrip(data as unknown as Trip);
    const [d, c, s, a] = await Promise.all([
      supabase.from('trip_days').select('id, day_index, date, title, stop_id').eq('trip_id', id).order('day_index'),
      supabase.rpc('trip_continents', { trip: id }),
      supabase.from('saved_trips').select('trip_id').eq('trip_id', id).eq('user_id', me!).maybeSingle(),
      supabase.from('activities').select('id, day_id, slot, position, title, places(name, lat, lng)').eq('trip_id', id).order('position'),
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

  // Ajoute une activité à une journée. Le lieu est localisé ; s'il est introuvable, on ne l'enregistre pas.
  async function insertActivity(dayId: string, title: string, slot: Slot, placeText: string, notes: string | null): Promise<boolean> {
    setError(null);
    let placeId: string | null = null;
    if (placeText) {
      const geo = await geocode(placeText);
      if (!geo) { setError(`Lieu introuvable : précisez la ville ou l’adresse (« ${placeText} »).`); return false; }
      const { data: place, error: pe } = await supabase.from('places').insert({
        provider: 'user', name: placeText, lat: geo.lat, lng: geo.lng, created_by: me,
      }).select('id').single();
      if (pe) { setError(pe.message); return false; }
      placeId = place.id as string;
    }
    const position = activities.filter((x) => x.day_id === dayId).length + 1;
    const { data, error } = await supabase.from('activities').insert({
      trip_id: id, day_id: dayId, slot, position, title, notes, origin: 'user', place_id: placeId,
    }).select('id, day_id, slot, position, title, places(name, lat, lng)').single();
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
    await insertActivity(dayId, idea.title, idea.slot, `${idea.title}, ${city}`, `Idée Triply (à vérifier) : ${idea.note}`);
  }

  // Points de la carte : tous les jours, ou un jour choisi. Un road trip affiche ses étapes.
  const slotRank = (s: Slot) => SLOTS.findIndex((x) => x.value === s);
  const dayRank = (dayId: string) => days.find((d) => d.id === dayId)?.day_index ?? 0;
  const located = activities
    .filter((a) => a.places?.lat != null && a.places?.lng != null)
    .sort((a, b) => dayRank(a.day_id) - dayRank(b.day_id) || slotRank(a.slot) - slotRank(b.slot) || a.position - b.position);
  const stopPoints: MapPoint[] = (trip?.trip_stops ?? [])
    .filter((s) => s.lat != null && s.lng != null)
    .sort((a, b) => a.position - b.position)
    .map((s) => ({ key: s.id, lat: s.lat as number, lng: s.lng as number, label: s.label }));
  const dayPoints: MapPoint[] = located
    .filter((a) => mapDay === 'all' || a.day_id === mapDay)
    .map((a) => ({ key: a.id, lat: a.places!.lat as number, lng: a.places!.lng as number, label: `${a.title} — ${a.places!.name}` }));
  const isRoadTrip = (trip?.trip_stops?.length ?? 0) > 1;
  const mapPoints = mapDay === 'all' && isRoadTrip && stopPoints.length > 1 ? stopPoints : dayPoints;

  async function removeActivity(activityId: string) {
    setError(null);
    const { error } = await supabase.from('activities').delete().eq('id', activityId);
    if (error) setError(error.message);
    else setActivities((list) => list.filter((x) => x.id !== activityId));
  }

  // Programme proposé par l'IA (serveur) : suggestions à vérifier, jamais présentées comme certaines.
  async function generateProgram() {
    if (generating) return;
    setGenerating(true); setError(null);
    const { data, error: fnError } = await supabase.functions.invoke('generate-itinerary', { body: { trip_id: id } });
    setGenerating(false);
    if (fnError) {
      let msg = 'Le programme n’a pas pu être généré. Réessaie plus tard.';
      try { const body = await (fnError as { context?: { json?: () => Promise<{ error?: string }> } }).context?.json?.(); if (body?.error) msg = body.error; } catch { /* message par défaut */ }
      setError(msg); return;
    }
    if (data?.error) { setError(data.error); return; }
    await load();
  }

  async function remove() {
    const go = Platform.OS === 'web'
      ? window.confirm('Supprimer ce voyage ? Cette action est irréversible.')
      : await new Promise<boolean>((res) => Alert.alert('Supprimer ce voyage ?', 'Cette action est irréversible.', [
          { text: 'Annuler', style: 'cancel', onPress: () => res(false) },
          { text: 'Supprimer', style: 'destructive', onPress: () => res(true) },
        ]));
    if (!go) return;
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

  const stops = (trip.trip_stops ?? []).slice().sort((a, b) => a.position - b.position);

  return (
    <Screen header={<BackHeader title={trip.title} fallback="/trips" />}>
      <Scene scene={tripScene(trip)} height={190} radius={24} title={stops[0]?.label ?? trip.title} fallbackSeed={trip.id} style={{ marginBottom: space.lg }}>
        <Shade style={{ paddingHorizontal: space.lg, paddingBottom: space.md }}>
          <Text style={{ color: '#FFFFFF', fontFamily: fonts.display, fontSize: 26 }}>{trip.title}</Text>
          <Text style={{ color: '#FFFFFF', fontFamily: fonts.medium, fontSize: 13 }}>{trip.start_date || trip.end_date ? formatDateRange(trip.start_date, trip.end_date) : (trip.date_flexibility ?? 'Dates à définir')}{trip.kind === 'past' ? ' · voyage réalisé' : ''}</Text>
        </Shade>
      </Scene>

      {!isOwner && trip.owner ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: space.md }}>
          <Avatar path={trip.owner.avatar_path} name={trip.owner.display_name} size={32} />
          <Text style={[type.label, { marginLeft: space.sm, marginRight: 4 }]}>{trip.owner.display_name}</Text>
          {trip.owner.is_creator ? <Certified size={16} /> : null}
        </View>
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

      <Card>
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
                <Chip label="Hôtels sur Booking" onPress={() => Linking.openURL(`https://www.booking.com/searchresults.html?ss=${encodeURIComponent(found.city)}`)} />
                <Chip label="Activités sur GetYourGuide" onPress={() => Linking.openURL(`https://www.getyourguide.fr/s/?q=${encodeURIComponent(found.city)}`)} />
              </View>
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
      </Card>

      <Card>
        <Text style={type.label}>Carte</Text>
        {days.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: space.sm }}>
            <Chip label="Tout le voyage" selected={mapDay === 'all'} onPress={() => setMapDay('all')} />
            {days.map((d) => (
              <Chip key={d.id} label={`Jour ${d.day_index}`} selected={mapDay === d.id} onPress={() => setMapDay(d.id)} />
            ))}
          </View>
        ) : null}
        <TripMap
          points={mapPoints}
          connect
          emptyText="Ajoutez un lieu (ville ou adresse) à une activité : il apparaîtra ici sur la carte."
        />
      </Card>

      <Card>
        <Text style={type.label}>Programme</Text>
        {isOwner && days.length > 0 && activities.length === 0 ? (
          <View style={{ gap: space.sm, marginBottom: space.md }}>
            <Button label={generating ? 'Génération en cours…' : 'Proposer un programme avec l’IA'} onPress={generateProgram} />
            <Text style={type.small}>Propositions à vérifier : horaires, disponibilités et prix ne sont pas garantis.</Text>
          </View>
        ) : null}
        {error ? <ErrorText>{error}</ErrorText> : null}
        {days.length ? days.map((d) => {
          const dayActs = activities.filter((x) => x.day_id === d.id);
          const stopLabel = stops.find((s) => s.id === d.stop_id)?.label;
          return (
            <View key={d.id} style={{ marginTop: space.md }}>
              <Text style={[type.label, { color: colors.coralInk }]}>
                Jour {d.day_index}{stopLabel ? ` — ${stopLabel}` : ''}{d.date ? ` — ${new Date(d.date + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}` : ''}
              </Text>
              {dayActs.length ? SLOTS.map((slot) => {
                const items = dayActs.filter((x) => x.slot === slot.value);
                if (!items.length) return null;
                return (
                  <View key={slot.value} style={{ marginTop: 6 }}>
                    <Text style={[type.small, { fontFamily: fonts.bold }]}>{slot.label}</Text>
                    {items.map((x) => (
                      <View key={x.id} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 }}>
                        <Text style={[type.body, { flex: 1 }]}>• {x.title}{x.places?.name ? ` — ${x.places.name}` : ''}</Text>
                        {isOwner ? (
                          <Button label="Retirer" variant="ghost" small onPress={() => removeActivity(x.id)} />
                        ) : null}
                      </View>
                    ))}
                  </View>
                );
              }) : <Text style={[type.small, { marginTop: 4 }]}>Aucune activité pour ce jour.</Text>}

              {isOwner && addingDay !== d.id ? (
                <Button label="Ajouter une activité" icon="add" variant="secondary" small onPress={() => { setAddingDay(d.id); setNewTitle(''); setError(null); }} />
              ) : null}
              {isOwner && addingDay === d.id ? (
                <View style={{ marginTop: space.sm }}>
                  <Field label="Activité" value={newTitle} onChangeText={setNewTitle} placeholder="Visite du Colisée" />
                  <Field label="Lieu (ville ou adresse, facultatif)" hint="Sert à placer l’activité sur la carte" value={newPlace} onChangeText={setNewPlace} placeholder="Piazza del Colosseo, Rome" />
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: space.sm }}>
                    {SLOTS.map((s) => (
                      <Chip key={s.value} label={s.label} selected={newSlot === s.value} onPress={() => setNewSlot(s.value)} />
                    ))}
                  </View>
                  <Button label="Ajouter" onPress={() => addActivity(d.id)} />
                  <Button label="Annuler" variant="ghost" onPress={() => setAddingDay(null)} />
                </View>
              ) : null}
            </View>
          );
        }) : <Text style={type.small}>Les journées apparaîtront une fois les dates fixées.</Text>}
        <Text style={[type.small, { marginTop: space.md }]}>Vous ajoutez vos activités à la main. La suggestion par l’IA viendra ensuite.</Text>
      </Card>

      {isOwner ? (
        <>
          <VisibilityPicker value={trip.visibility} onChange={setVisibility} />
          <ErrorText>{error}</ErrorText>
          <Button label="Supprimer le voyage" variant="danger" onPress={remove} />
        </>
      ) : (
        <>
          <ErrorText>{error}</ErrorText>
          <Button label={saved ? '❤️ Enregistré' : '♡ Enregistrer ce voyage'} variant={saved ? 'secondary' : 'primary'} onPress={toggleSave} />
        </>
      )}
    </Screen>
  );
}
