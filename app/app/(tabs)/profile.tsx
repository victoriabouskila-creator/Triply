import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { Avatar, Button, Card, Screen } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { t } from '@/lib/i18n';
import { supabase } from '@/lib/supabase';
import { colors, space, type } from '@/lib/theme';
import type { Continent } from '@/lib/types';

interface ContinentRow { continent: Continent; trip_count: number }

export default function MyProfile() {
  const { profile, session, signOut } = useAuth();
  const router = useRouter();
  const [stats, setStats] = useState({ trips: 0, friends: 0, saved: 0 });
  const [continents, setContinents] = useState<ContinentRow[]>([]);
  const [pending, setPending] = useState(0);

  useFocusEffect(useCallback(() => {
    const me = session?.user.id;
    if (!me) return;
    (async () => {
      const [tr, fr, sv, cont, req] = await Promise.all([
        supabase.from('trips').select('id', { count: 'exact', head: true }).eq('owner_id', me),
        supabase.from('friendships').select('requester_id', { count: 'exact', head: true }).eq('status', 'accepted'),
        supabase.from('saved_trips').select('trip_id', { count: 'exact', head: true }).eq('user_id', me),
        supabase.rpc('my_saved_trips_by_continent'),
        supabase.from('friendships').select('requester_id', { count: 'exact', head: true }).eq('status', 'pending').eq('addressee_id', me),
      ]);
      setStats({ trips: tr.count ?? 0, friends: fr.count ?? 0, saved: sv.count ?? 0 });
      setContinents((cont.data as ContinentRow[]) ?? []);
      setPending(req.count ?? 0);
    })();
  }, [session]));

  if (!profile) return <Screen><Text style={type.body}>Chargement…</Text></Screen>;

  return (
    <Screen>
      <View style={{ alignItems: 'center', marginTop: space.lg }}>
        <Avatar path={profile.avatar_path} name={profile.display_name} size={104} />
        <Text style={[type.title, { marginTop: space.md }]}>{profile.display_name}</Text>
        <Text style={type.small}>@{profile.username}{profile.is_private ? ' · profil privé' : ''}</Text>
        {profile.bio ? <Text style={[type.body, { textAlign: 'center', marginTop: space.sm }]}>{profile.bio}</Text> : null}
      </View>

      <View style={{ flexDirection: 'row', justifyContent: 'space-around', marginVertical: space.xl }}>
        <Stat n={stats.trips} label="Voyages" />
        <Stat n={stats.friends} label="Amis" />
        <Stat n={stats.saved} label="Enregistrés" />
      </View>

      <Button label="Modifier le profil" variant="secondary" onPress={() => router.push('/profile/edit')} />
      {pending ? (
        <Card style={{ marginTop: space.md }}>
          <Text style={type.label}>{pending} demande{pending > 1 ? 's' : ''} d’ami en attente</Text>
          <Text style={type.small}>Ouvrez le profil de la personne depuis Explorer pour accepter.</Text>
        </Card>
      ) : null}

      <Text style={[type.h2, { marginTop: space.xl, marginBottom: space.md }]}>Voyages enregistrés ❤️</Text>
      {continents.length === 0 ? (
        <Text style={type.small}>Enregistrez les voyages qui vous inspirent : ils seront classés ici par continent.</Text>
      ) : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.md }}>
          {continents.map((c) => (
            <Card key={c.continent} style={{ width: '47%', backgroundColor: colors.primary }}>
              <Text style={{ color: '#fff', fontWeight: '700', fontSize: 16 }}>{t.continents[c.continent]}</Text>
              <Text style={{ color: '#ffffffcc' }}>{c.trip_count} voyage{c.trip_count > 1 ? 's' : ''}</Text>
            </Card>
          ))}
        </View>
      )}

      <Button label="Se déconnecter" variant="ghost" onPress={signOut} style={{ marginTop: space.xxl }} />
    </Screen>
  );
}

function Stat({ n, label }: { n: number; label: string }) {
  return (
    <View style={{ alignItems: 'center' }} accessible accessibilityLabel={`${n} ${label}`}>
      <Text style={type.h2}>{n}</Text>
      <Text style={type.small}>{label}</Text>
    </View>
  );
}
