import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { ReviewPrompt } from '@/components/ReviewPrompt';
import { TRIP_SELECT, TripCard } from '@/components/TripCard';
import { Button, Chip, EmptyState, Screen } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { t } from '@/lib/i18n';
import { supabase } from '@/lib/supabase';
import { space, type } from '@/lib/theme';
import { needsReview, tripPhase, type Trip, type TripPhase } from '@/lib/types';

const PHASES: TripPhase[] = ['upcoming', 'ongoing', 'past', 'draft'];

// Uniquement MES voyages (owner_id = moi). Les voyages d'autres personnes
// enregistrés avec un cœur sont dans Profil › Voyages enregistrés.
export default function MyTrips() {
  const { session } = useAuth();
  const router = useRouter();
  const [trips, setTrips] = useState<Trip[]>([]);
  const [phase, setPhase] = useState<TripPhase>('upcoming');
  const [loaded, setLoaded] = useState(false);

  useFocusEffect(useCallback(() => {
    if (!session) return;
    supabase.from('trips').select(TRIP_SELECT).eq('owner_id', session.user.id)
      .order('start_date', { ascending: true, nullsFirst: false })
      .then(({ data }) => { setTrips((data as unknown as Trip[]) ?? []); setLoaded(true); });
  }, [session]));

  const groups = useMemo(() => {
    const g: Record<TripPhase, Trip[]> = { upcoming: [], ongoing: [], past: [], draft: [] };
    trips.forEach((tr) => g[tripPhase(tr)].push(tr));
    g.past.reverse();
    return g;
  }, [trips]);

  return (
    <Screen title="Mes voyages">
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: space.md }}>
        {PHASES.map((p) => (
          <Chip key={p} label={`${t.phases[p]} (${groups[p].length})`} selected={phase === p} onPress={() => setPhase(p)} />
        ))}
      </View>
      <ReviewPrompt trips={trips.filter(needsReview)} />
      {loaded && groups[phase].length === 0 ? (
        <EmptyState
          title={trips.length ? 'Rien ici' : 'Aucun voyage pour l’instant'}
          text={trips.length ? 'Aucun voyage dans cette catégorie.' : 'Créez votre premier voyage en quelques secondes.'}
          action={<Button label="Créer un voyage" onPress={() => router.push('/create')} />}
        />
      ) : null}
      {groups[phase].map((tr) => <TripCard key={tr.id} trip={tr} />)}
      {!loaded ? <Text style={type.small}>Chargement…</Text> : null}
    </Screen>
  );
}
