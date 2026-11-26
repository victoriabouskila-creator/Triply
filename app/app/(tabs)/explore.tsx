import { Link } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { TRIP_SELECT, TripCard } from '@/components/TripCard';
import { Avatar, EmptyState, Field, Screen } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { colors, HIT, space, type } from '@/lib/theme';
import type { Profile, Trip } from '@/lib/types';

// Phase 1 : recherche de voyageurs + voyages publics par destination.
// Phase 7 : filtres (continent, budget, type…), « Les adresses de mes amis », collections éditoriales.
export default function Explore() {
  const [q, setQ] = useState('');
  const [people, setPeople] = useState<Profile[]>([]);
  const [trips, setTrips] = useState<Trip[]>([]);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) { setPeople([]); setTrips([]); return; }
    const h = setTimeout(async () => {
      const like = `%${term.replace(/[%_]/g, '')}%`;
      const [p, s] = await Promise.all([
        supabase.rpc('search_profiles', { q: term, max_results: 10 }),
        supabase.from('trip_stops').select('trip_id').ilike('label', like).limit(40),
      ]);
      setPeople((p.data as Profile[]) ?? []);
      const ids = [...new Set(((s.data as { trip_id: string }[]) ?? []).map((x) => x.trip_id))];
      if (ids.length) {
        const t = await supabase.from('trips').select(TRIP_SELECT).in('id', ids).neq('status', 'draft').limit(20);
        setTrips((t.data as unknown as Trip[]) ?? []);
      } else setTrips([]);
    }, 300);
    return () => clearTimeout(h);
  }, [q]);

  return (
    <Screen title="Explorer">
      <Field label="Rechercher" value={q} onChangeText={setQ} placeholder="Une ville, un pays, un ami…" autoCapitalize="none" returnKeyType="search" />
      {q.trim().length >= 2 && !people.length && !trips.length ? (
        <EmptyState title="Aucun résultat" text="Essayez un autre nom de ville ou d’utilisateur." />
      ) : null}

      {people.length ? <Text style={[type.h2, { marginBottom: space.sm }]}>Voyageurs</Text> : null}
      {people.map((p) => (
        <Link key={p.id} href={`/user/${p.id}`} asChild>
          <Pressable accessibilityRole="link" style={{ flexDirection: 'row', alignItems: 'center', minHeight: HIT + 12, borderBottomWidth: 1, borderBottomColor: colors.line }}>
            <Avatar path={p.avatar_path} name={p.display_name} size={40} />
            <View style={{ marginLeft: space.md }}>
              <Text style={type.label}>{p.display_name}</Text>
              <Text style={type.small}>@{p.username}{p.is_private ? ' · profil privé' : ''}</Text>
            </View>
          </Pressable>
        </Link>
      ))}

      {trips.length ? <Text style={[type.h2, { marginVertical: space.md }]}>Voyages</Text> : null}
      {trips.map((t) => <TripCard key={t.id} trip={t} showOwner />)}
    </Screen>
  );
}
