import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Platform, Text, View } from 'react-native';
import { BackHeader } from '@/components/Header';
import { Scene, Shade } from '@/components/Scene';
import { TRIP_SELECT, tripScene } from '@/components/TripCard';
import { Avatar, Button, Card, Certified, EmptyState, ErrorText, Screen, VisibilityPicker } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { formatDateRange, t } from '@/lib/i18n';
import { supabase } from '@/lib/supabase';
import { colors, fonts, space, type } from '@/lib/theme';
import type { Continent, Trip, Visibility } from '@/lib/types';

interface Day { id: string; day_index: number; date: string | null; title: string | null }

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

  const me = session?.user.id;
  const isOwner = trip?.owner_id === me;

  const load = useCallback(async () => {
    // La base ne renvoie le voyage QUE si on a le droit de le voir.
    const { data } = await supabase.from('trips').select(TRIP_SELECT).eq('id', id).maybeSingle();
    if (!data) { setState('denied'); return; }
    setTrip(data as unknown as Trip);
    const [d, c, s] = await Promise.all([
      supabase.from('trip_days').select('id, day_index, date, title').eq('trip_id', id).order('day_index'),
      supabase.rpc('trip_continents', { trip: id }),
      supabase.from('saved_trips').select('trip_id').eq('trip_id', id).eq('user_id', me!).maybeSingle(),
    ]);
    setDays((d.data as Day[]) ?? []);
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
          <Text style={{ color: '#FFFFFF', fontFamily: fonts.medium, fontSize: 13 }}>{formatDateRange(trip.start_date, trip.end_date)}{trip.kind === 'past' ? ' · voyage réalisé' : ''}</Text>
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
        <Text style={type.label}>Journées</Text>
        {days.length ? days.map((d) => (
          <Text key={d.id} style={type.body}>
            Jour {d.day_index}{d.date ? ` — ${new Date(d.date + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}` : ''}
          </Text>
        )) : <Text style={type.small}>Les journées apparaîtront une fois les dates fixées.</Text>}
        <Text style={[type.small, { marginTop: space.sm }]}>Le programme détaillé (matin, déjeuner, après-midi…) arrive avec l’IA en phase 2.</Text>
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
