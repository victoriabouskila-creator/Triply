import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Platform, Text, View } from 'react-native';
import { BackHeader } from '@/components/Header';
import { Scene, Shade } from '@/components/Scene';
import { TRIP_SELECT, tripScene } from '@/components/TripCard';
import { Avatar, Button, Card, Certified, Chip, EmptyState, ErrorText, Field, Screen, VisibilityPicker } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { formatDateRange, t } from '@/lib/i18n';
import { supabase } from '@/lib/supabase';
import { colors, fonts, space, type } from '@/lib/theme';
import type { Continent, Trip, Visibility } from '@/lib/types';

interface Day { id: string; day_index: number; date: string | null; title: string | null }
type Slot = 'morning' | 'lunch' | 'afternoon' | 'dinner' | 'evening';
interface Activity { id: string; day_id: string; slot: Slot; position: number; title: string }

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

  const me = session?.user.id;
  const isOwner = trip?.owner_id === me;

  const load = useCallback(async () => {
    // La base ne renvoie le voyage QUE si on a le droit de le voir.
    const { data } = await supabase.from('trips').select(TRIP_SELECT).eq('id', id).maybeSingle();
    if (!data) { setState('denied'); return; }
    setTrip(data as unknown as Trip);
    const [d, c, s, a] = await Promise.all([
      supabase.from('trip_days').select('id, day_index, date, title').eq('trip_id', id).order('day_index'),
      supabase.rpc('trip_continents', { trip: id }),
      supabase.from('saved_trips').select('trip_id').eq('trip_id', id).eq('user_id', me!).maybeSingle(),
      supabase.from('activities').select('id, day_id, slot, position, title').eq('trip_id', id).order('position'),
    ]);
    setDays((d.data as Day[]) ?? []);
    setActivities((a.data as Activity[]) ?? []);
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
    const { error } = saved
      ? await supabase.from('saved_trips').delete().eq('trip_id', id).eq('user_id', me!)
      : await supabase.from('saved_trips').insert({ trip_id: id, user_id: me! });
    if (error) setError(error.message); else setSaved(!saved);
  }

  async function addActivity(dayId: string) {
    const title = newTitle.trim();
    if (!title) { setError('Donnez un nom à l’activité.'); return; }
    setError(null);
    const position = activities.filter((x) => x.day_id === dayId).length + 1;
    const { data, error } = await supabase.from('activities').insert({
      trip_id: id, day_id: dayId, slot: newSlot, position, title, origin: 'user',
    }).select('id, day_id, slot, position, title').single();
    if (error) { setError(error.message); return; }
    setActivities((list) => [...list, data as Activity]);
    setNewTitle(''); setAddingDay(null);
  }

  async function removeActivity(activityId: string) {
    setError(null);
    const { error } = await supabase.from('activities').delete().eq('id', activityId);
    if (error) setError(error.message);
    else setActivities((list) => list.filter((x) => x.id !== activityId));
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
        <Text style={type.label}>Programme</Text>
        {days.length ? days.map((d) => {
          const dayActs = activities.filter((x) => x.day_id === d.id);
          return (
            <View key={d.id} style={{ marginTop: space.md }}>
              <Text style={[type.label, { color: colors.coralInk }]}>
                Jour {d.day_index}{d.date ? ` — ${new Date(d.date + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}` : ''}
              </Text>
              {dayActs.length ? SLOTS.map((slot) => {
                const items = dayActs.filter((x) => x.slot === slot.value);
                if (!items.length) return null;
                return (
                  <View key={slot.value} style={{ marginTop: 6 }}>
                    <Text style={[type.small, { fontFamily: fonts.bold }]}>{slot.label}</Text>
                    {items.map((x) => (
                      <View key={x.id} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 }}>
                        <Text style={[type.body, { flex: 1 }]}>• {x.title}</Text>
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
