import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { BackHeader } from '@/components/Header';
import { TRIP_SELECT, TripCard } from '@/components/TripCard';
import { EmptyState, Screen } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { t } from '@/lib/i18n';
import { supabase } from '@/lib/supabase';
import { colors, space } from '@/lib/theme';
import type { Continent, Trip } from '@/lib/types';

// Voyages enregistrés (♡) d'un continent donné, depuis « Enregistrés ❤️ » sur le profil.
export default function SavedContinent() {
  const { continent } = useLocalSearchParams<{ continent: string }>();
  const { session } = useAuth();
  const me = session!.user.id;
  const cont = continent as Continent;
  const [trips, setTrips] = useState<Trip[] | null>(null);

  useEffect(() => {
    (async () => {
      const { data: rows } = await supabase.rpc('my_saved_trips_by_continent');
      const ids = ((rows as { continent: string; trip_ids: string[] }[]) ?? []).find((r) => r.continent === cont)?.trip_ids ?? [];
      if (!ids.length) { setTrips([]); return; }
      const { data } = await supabase.from('trips').select(TRIP_SELECT).in('id', ids).order('created_at', { ascending: false });
      setTrips((data as unknown as Trip[]) ?? []);
    })();
  }, [cont, me]);

  return (
    <Screen header={<BackHeader title={t.continents[cont] ?? 'Enregistrés'} fallback="/profile" />}>
      {trips === null ? (
        <View style={{ paddingVertical: space.xl }}><ActivityIndicator color={colors.primary} /></View>
      ) : trips.length ? trips.map((tr) => <TripCard key={tr.id} trip={tr} showOwner />) : (
        <EmptyState icon="heart-outline" title="Rien ici" text="Aucun voyage enregistré dans ce continent." />
      )}
    </Screen>
  );
}
