import { Link, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { TRIP_SELECT, TripCard } from '@/components/TripCard';
import { Avatar, Button, EmptyState, Field, Screen } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { colors, HIT, space, type } from '@/lib/theme';
import type { Profile, Trip } from '@/lib/types';

// Phase 1 : recherche de voyageurs + voyages publics par destination.
// Les voyages des amis sont affichés sans recherche ; la RLS ne renvoie que ceux auxquels l'utilisateur a accès.
// Phase 7 : filtres (continent, budget, type…), « Les adresses de mes amis », collections éditoriales.
export default function Explore() {
  const { session } = useAuth();
  const me = session?.user.id;
  const router = useRouter();
  const [q, setQ] = useState('');
  const [people, setPeople] = useState<Profile[]>([]);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [friendTrips, setFriendTrips] = useState<Trip[]>([]);

  useEffect(() => {
    if (!me) return;
    let active = true;
    (async () => {
      const { data: rows } = await supabase.from('friendships').select('requester_id, addressee_id')
        .eq('status', 'accepted').or(`requester_id.eq.${me},addressee_id.eq.${me}`);
      const friendIds = ((rows ?? []) as { requester_id: string; addressee_id: string }[])
        .map((r) => (r.requester_id === me ? r.addressee_id : r.requester_id));
      if (!friendIds.length) { if (active) setFriendTrips([]); return; }
      const t = await supabase.from('trips').select(TRIP_SELECT).in('owner_id', friendIds)
        .neq('status', 'draft').order('updated_at', { ascending: false }).limit(30);
      if (active) setFriendTrips((t.data as unknown as Trip[]) ?? []);
    })();
    return () => { active = false; };
  }, [me]);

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
      <Button label="Mes idées ♡" variant="secondary" onPress={() => router.push('/ideas')} />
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

      {q.trim().length < 2 && friendTrips.length ? (
        <Text style={[type.h2, { marginVertical: space.md }]}>Les voyages de mes amis</Text>
      ) : null}
      {q.trim().length < 2 ? friendTrips.map((t) => <TripCard key={t.id} trip={t} showOwner />) : null}
    </Screen>
  );
}
