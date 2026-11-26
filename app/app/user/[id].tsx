import { Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { TRIP_SELECT, TripCard } from '@/components/TripCard';
import { Avatar, Button, EmptyState, ErrorText, Screen } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { space, type } from '@/lib/theme';
import type { Profile, Trip } from '@/lib/types';

interface Rel { friend: 'none' | 'pending' | 'accepted'; friend_incoming: boolean; following: 'none' | 'pending' | 'accepted'; blocked: boolean }

export default function UserProfile() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useAuth();
  const me = session!.user.id;
  const [profile, setProfile] = useState<Profile | null>(null);
  const [rel, setRel] = useState<Rel | null>(null);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data } = await supabase.from('profiles')
      .select('id, username, display_name, bio, avatar_path, is_private, updated_at').eq('id', id).maybeSingle();
    if (!data) { setMissing(true); return; }
    setProfile(data as Profile);
    const [r, t] = await Promise.all([
      supabase.rpc('relationship_with', { other: id }),
      // Seuls les voyages visibles pour moi sont renvoyés (règles de la base).
      supabase.from('trips').select(TRIP_SELECT).eq('owner_id', id).neq('status', 'draft').order('start_date', { ascending: false }),
    ]);
    setRel(r.data as Rel);
    setTrips((t.data as unknown as Trip[]) ?? []);
  }, [id]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  async function run(p: PromiseLike<{ error: { message: string } | null }>) {
    setError(null);
    const { error } = await p;
    if (error) setError(error.message);
    await load();
  }

  if (missing || id === me) {
    return <Screen><EmptyState title="Profil indisponible" text="Ce profil n’existe pas ou n’est pas accessible." /></Screen>;
  }
  if (!profile || !rel) return <Screen><Text style={type.small}>Chargement…</Text></Screen>;

  return (
    <Screen>
      <Stack.Screen options={{ title: profile.display_name }} />
      <View style={{ alignItems: 'center', marginBottom: space.lg }}>
        <Avatar path={profile.avatar_path} name={profile.display_name} size={96} />
        <Text style={[type.title, { marginTop: space.md }]}>{profile.display_name}</Text>
        <Text style={type.small}>@{profile.username}{profile.is_private ? ' · profil privé' : ''}</Text>
        {profile.bio ? <Text style={[type.body, { textAlign: 'center', marginTop: space.sm }]}>{profile.bio}</Text> : null}
      </View>

      {rel.blocked ? (
        <Button label="Débloquer" variant="secondary" onPress={() => run(supabase.from('blocks').delete().eq('blocker_id', me).eq('blocked_id', id))} />
      ) : (
        <>
          {rel.friend === 'accepted' ? (
            <Button label="Amis ✓ — Retirer" variant="secondary"
              onPress={() => run(supabase.from('friendships').delete().or(`and(requester_id.eq.${me},addressee_id.eq.${id}),and(requester_id.eq.${id},addressee_id.eq.${me})`))} />
          ) : rel.friend_incoming ? (
            <>
              <Button label="Accepter la demande d’ami"
                onPress={() => run(supabase.from('friendships').update({ status: 'accepted' }).eq('requester_id', id).eq('addressee_id', me))} />
              <Button label="Refuser" variant="ghost"
                onPress={() => run(supabase.from('friendships').delete().eq('requester_id', id).eq('addressee_id', me))} />
            </>
          ) : rel.friend === 'pending' ? (
            <Button label="Demande envoyée — Annuler" variant="secondary"
              onPress={() => run(supabase.from('friendships').delete().eq('requester_id', me).eq('addressee_id', id))} />
          ) : (
            <Button label="Ajouter en ami" onPress={() => run(supabase.from('friendships').insert({ requester_id: me, addressee_id: id }))} />
          )}

          {rel.following === 'none' ? (
            <Button label="Suivre" variant="secondary" onPress={() => run(supabase.from('follows').insert({ follower_id: me, followee_id: id }))} />
          ) : (
            <Button label={rel.following === 'pending' ? 'Abonnement en attente — Annuler' : 'Abonné ✓ — Ne plus suivre'} variant="secondary"
              onPress={() => run(supabase.from('follows').delete().eq('follower_id', me).eq('followee_id', id))} />
          )}
          <Button label="Bloquer" variant="ghost" onPress={() => run(supabase.from('blocks').insert({ blocker_id: me, blocked_id: id }))} />
          <Button label="Signaler ce profil" variant="ghost"
            onPress={() => run(supabase.from('reports').insert({ reporter_id: me, target_type: 'profile', target_id: id, reason: 'Signalé depuis le profil' }))} />
        </>
      )}
      <ErrorText>{error}</ErrorText>

      <Text style={[type.h2, { marginVertical: space.md }]}>Voyages</Text>
      {trips.length ? trips.map((t) => <TripCard key={t.id} trip={t} />) : (
        <Text style={type.small}>{profile.is_private && rel.friend !== 'accepted' ? 'Ce profil est privé.' : 'Aucun voyage partagé avec vous.'}</Text>
      )}
    </Screen>
  );
}
