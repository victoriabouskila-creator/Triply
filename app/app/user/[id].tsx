import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { BackHeader } from '@/components/Header';
import { TRIP_SELECT, TripCard } from '@/components/TripCard';
import { Avatar, Button, Certified, EmptyState, ErrorText, Screen, SectionTitle } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { startDm } from '@/lib/messages';
import { profileCounts, social, type Counts } from '@/lib/social';
import { supabase } from '@/lib/supabase';
import { colors, fonts, radius, shadow, space, type } from '@/lib/theme';
import { PROFILE_FIELDS, type Profile, type Trip } from '@/lib/types';

interface Rel { friend: 'none' | 'pending' | 'accepted'; friend_incoming: boolean; following: 'none' | 'pending' | 'accepted'; blocked: boolean }

export default function UserProfile() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useAuth();
  const router = useRouter();
  const me = session!.user.id;
  const [profile, setProfile] = useState<Profile | null>(null);
  const [rel, setRel] = useState<Rel | null>(null);
  const [counts, setCounts] = useState<Counts | null>(null);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data } = await supabase.from('profiles').select(PROFILE_FIELDS).eq('id', id).maybeSingle();
    if (!data) { setMissing(true); return; }
    setProfile(data as Profile);
    const [r, t, c] = await Promise.all([
      supabase.rpc('relationship_with', { other: id }),
      supabase.from('trips').select(TRIP_SELECT).eq('owner_id', id).neq('status', 'draft').order('created_at', { ascending: false }),
      profileCounts(id),
    ]);
    setRel(r.data as Rel);
    setTrips((t.data as unknown as Trip[]) ?? []);
    setCounts(c);
  }, [id]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  async function run(p: Promise<{ error: { message: string } | null }>) {
    setError(null);
    const { error } = await p;
    if (error) setError(error.message);
    await load();
  }

  if (missing || id === me) {
    return <Screen header={<BackHeader />}><EmptyState icon="person-outline" title="Profil indisponible" text="Ce profil n’existe pas ou n’est pas accessible." /></Screen>;
  }
  if (!profile || !rel) return <Screen header={<BackHeader />}><Text style={type.small}>Chargement…</Text></Screen>;

  const stat = (n: number | undefined, label: string) => (
    <View style={{ flex: 1, alignItems: 'center' }} accessible accessibilityLabel={`${n ?? 0} ${label}`}>
      <Text style={{ fontFamily: fonts.bold, fontSize: 17, color: colors.ink }}>{n ?? '–'}</Text>
      <Text style={[type.small, { fontSize: 11 }]}>{label}</Text>
    </View>
  );

  return (
    <Screen header={<BackHeader />}>
      <View style={{ alignItems: 'center' }}>
        <Avatar path={profile.avatar_path} name={profile.username} size={92} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: space.md }}>
          {/* Sur le profil d'un autre, on montre seulement son @ (pas son prénom ni son nom). */}
          <Text style={{ fontFamily: fonts.display, fontSize: 24, color: colors.ink }}>@{profile.username}</Text>
          {profile.is_creator ? <Certified size={22} withLabel /> : null}
        </View>
        <Text style={type.small}>{profile.is_private ? 'Profil privé' : 'Profil public'}</Text>
        {profile.bio ? <Text style={[type.body, { textAlign: 'center', marginTop: space.sm }]}>{profile.bio}</Text> : null}
      </View>
      <View style={{ flexDirection: 'row', backgroundColor: colors.card, borderRadius: radius.md, paddingVertical: 12, marginTop: space.lg, ...shadow }}>
        {stat(counts?.trips, 'Carnets')}{stat(counts?.friends, 'Amis')}{stat(counts?.followers, 'Abonnés')}{stat(counts?.following, 'Abonnements')}
      </View>

      <View style={{ marginTop: space.md }}>
        {rel.blocked ? (
          <Button label="Débloquer" variant="secondary" onPress={() => run(social.unblock(me, id))} />
        ) : (
          <>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {rel.friend === 'accepted' ? (
                <Button label="Amis ✓" icon="people" variant="secondary" style={{ flex: 1 }} onPress={() => run(social.unfriend(me, id))} accessibilityHint="Retire cette personne de vos amis" />
              ) : rel.friend_incoming ? (
                <Button label="Accepter" style={{ flex: 1 }} onPress={() => run(social.accept(me, id))} />
              ) : rel.friend === 'pending' ? (
                <Button label="Demande envoyée" variant="secondary" style={{ flex: 1 }} onPress={() => run(social.cancel(me, id))} accessibilityHint="Annule la demande" />
              ) : (
                <Button label="+ Ami" icon="person-add" style={{ flex: 1 }} onPress={() => run(social.addFriend(me, id))} />
              )}
              {rel.following === 'none' ? (
                <Button label="Suivre" variant="follow" style={{ flex: 1 }} onPress={() => run(social.follow(me, id))} />
              ) : (
                <Button label={rel.following === 'pending' ? 'En attente' : 'Abonné ✓'} variant="secondary" style={{ flex: 1 }} onPress={() => run(social.unfollow(me, id))} accessibilityHint="Ne plus suivre" />
              )}
            </View>
            {rel.friend === 'accepted' ? (
              <Button label="Envoyer un message" icon="chatbubble-ellipses-outline" variant="secondary" style={{ marginTop: 8 }}
                onPress={async () => { try { const t = await startDm(id); router.push(`/messages/${t}`); } catch (e) { setError(e instanceof Error ? e.message : 'Conversation impossible.'); } }} />
            ) : null}
            {rel.friend_incoming ? <Button label="Refuser la demande" variant="ghost" small onPress={() => run(social.refuse(me, id))} /> : null}
            <Text style={[type.small, { textAlign: 'center', marginTop: 6 }]}>
              {profile.is_creator ? 'Suivre ne demande pas d’être amis : vous voyez ses carnets publics.' : '« + Ami » donne accès aux carnets « Amis » après acceptation.'}
            </Text>
            <View style={{ flexDirection: 'row', justifyContent: 'center' }}>
              <Button label="Bloquer" variant="ghost" small onPress={() => run(social.block(me, id))} />
              <Button label="Signaler" variant="ghost" small onPress={() => run(social.report(me, id, 'Signalé depuis le profil'))} />
            </View>
          </>
        )}
      </View>
      <ErrorText>{error}</ErrorText>

      <SectionTitle>Carnets</SectionTitle>
      {trips.length ? trips.map((t) => <TripCard key={t.id} trip={t} />) : (
        <Text style={type.small}>{profile.is_private && rel.friend !== 'accepted' && rel.following !== 'accepted' ? 'Ce profil est privé.' : 'Aucun carnet partagé avec vous.'}</Text>
      )}
    </Screen>
  );
}
