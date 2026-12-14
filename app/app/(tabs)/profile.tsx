import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Platform, Pressable, Text, View } from 'react-native';
import { PostCard } from '@/components/PostCard';
import { Scene, Shade } from '@/components/Scene';
import { TRIP_SELECT, TripCard } from '@/components/TripCard';
import { Avatar, Button, Certified, EmptyState, IconButton, Screen, Segmented } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { t } from '@/lib/i18n';
import { deletePost, listMyPosts, type Post } from '@/lib/posts';
import type { SceneKey } from '@/lib/scenes';
import { profileCounts, type Counts } from '@/lib/social';
import { supabase } from '@/lib/supabase';
import { colors, fonts, radius, shadow, space, type } from '@/lib/theme';
import type { Continent, Trip } from '@/lib/types';

interface ContinentRow { continent: Continent; trip_count: number }
const CONTINENT_SCENE: Partial<Record<Continent, SceneKey>> = { europe: 'paris', asia: 'tokyo', north_america: 'newyork', south_america: 'rio', africa: 'egypt', oceania: 'sydney' };

export default function MyProfile() {
  const { profile, session, signOut } = useAuth();
  const me = session?.user.id;
  const router = useRouter();
  const [counts, setCounts] = useState<Counts | null>(null);
  const [tab, setTab] = useState<'trips' | 'posts' | 'saved'>('trips');
  const [trips, setTrips] = useState<Trip[]>([]);
  const [posts, setPosts] = useState<Post[]>([]);
  const [continents, setContinents] = useState<ContinentRow[]>([]);
  const [postError, setPostError] = useState<string | null>(null);

  useFocusEffect(useCallback(() => {
    if (!me) return;
    (async () => {
      const [c, tr, cont, ps] = await Promise.all([
        profileCounts(me),
        supabase.from('trips').select(TRIP_SELECT).eq('owner_id', me).neq('status', 'draft').order('created_at', { ascending: false }),
        supabase.rpc('my_saved_trips_by_continent'),
        listMyPosts(me).catch(() => []),
      ]);
      setCounts(c);
      setTrips((tr.data as unknown as Trip[]) ?? []);
      setContinents((cont.data as ContinentRow[]) ?? []);
      setPosts(ps);
    })();
  }, [me]));

  // Supprime un de mes récits (texte, photos et réactions) après confirmation.
  async function removePost(post: Post) {
    const go = Platform.OS === 'web'
      ? window.confirm('Supprimer ce récit ? Cette action est irréversible.')
      : await new Promise<boolean>((res) => Alert.alert('Supprimer ce récit ?', 'Cette action est irréversible.', [
          { text: 'Annuler', style: 'cancel', onPress: () => res(false) },
          { text: 'Supprimer', style: 'destructive', onPress: () => res(true) },
        ]));
    if (!go) return;
    try {
      await deletePost(post);
      setPosts((list) => list.filter((p) => p.id !== post.id));
      setPostError(null);
    } catch (e) {
      setPostError(e instanceof Error ? e.message : 'Suppression impossible.');
    }
  }

  if (!profile) return <Screen><Text style={type.body}>Chargement…</Text></Screen>;

  const stat = (n: number | undefined, label: string) => (
    <View style={{ flex: 1, alignItems: 'center' }} accessible accessibilityLabel={`${n ?? 0} ${label}`}>
      <Text style={{ fontFamily: fonts.bold, fontSize: 18, color: colors.ink }}>{n ?? '–'}</Text>
      <Text style={[type.small, { fontSize: 11 }]}>{label}</Text>
    </View>
  );

  return (
    <Screen header={
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: space.lg, paddingRight: 6, height: 52 }}>
        <Text style={{ fontFamily: fonts.bold, fontSize: 18, color: colors.ink }}>@{profile.username}</Text>
        <IconButton icon="settings-outline" label="Modifier le profil et la confidentialité" onPress={() => router.push('/profile/edit')} />
      </View>
    }>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <Avatar path={profile.avatar_path} name={profile.display_name} size={78} ring={colors.coral} />
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text style={{ fontFamily: fonts.display, fontSize: 22, color: colors.ink, flexShrink: 1 }} numberOfLines={1}>{profile.display_name}</Text>
            {profile.is_creator ? <Certified size={20} /> : null}
          </View>
          <View style={{ alignSelf: 'flex-start', marginTop: 4, backgroundColor: profile.is_private ? colors.violetSoft : colors.lagoonSoft, paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999 }}>
            <Text style={{ fontFamily: fonts.bold, fontSize: 12, color: profile.is_private ? colors.violetInk : colors.lagoonInk }}>{profile.is_private ? 'Profil privé' : 'Profil public'}</Text>
          </View>
        </View>
      </View>
      {profile.bio ? <Text style={[type.body, { marginTop: space.md }]}>{profile.bio}</Text> : null}

      <View style={{ flexDirection: 'row', backgroundColor: colors.card, borderRadius: radius.md, paddingVertical: 12, marginTop: space.md, ...shadow }}>
        {stat(counts?.trips, 'Carnets')}
      </View>
      <Pressable accessibilityRole="link" accessibilityLabel="Voir mes amis, abonnés et abonnements" onPress={() => router.push('/friends')}
        style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: colors.card, borderRadius: radius.md, paddingVertical: 12, paddingHorizontal: space.md, marginTop: space.sm, ...shadow }}>
        {stat(counts?.friends, 'Amis')}{stat(counts?.followers, 'Abonnés')}{stat(counts?.following, 'Abonnements')}
        <Ionicons name="chevron-forward" size={18} color={colors.muted} />
      </Pressable>
      <Button label="Modifier le profil" variant="secondary" onPress={() => router.push('/profile/edit')} style={{ marginTop: space.md }} />

      <View style={{ marginTop: space.lg }}>
        <Segmented label="Contenu du profil" value={tab} onChange={setTab} options={[{ value: 'trips', label: 'Carnets' }, { value: 'posts', label: 'Récits' }, { value: 'saved', label: 'Enregistrés ❤️' }]} />
      </View>
      <View style={{ marginTop: space.md }}>
        {tab === 'trips' ? (
          trips.length ? trips.map((tr) => <TripCard key={tr.id} trip={tr} />) : (
            <EmptyState icon="book-outline" title="Aucun carnet publié" text="Racontez un voyage que vous avez fait, avec vos adresses notées." action={<Button label="Raconter un voyage" onPress={() => router.push('/create')} />} />
          )
        ) : tab === 'posts' ? (
          <View style={{ gap: space.md }}>
            <Button label="Écrire un récit" icon="create-outline" onPress={() => router.push('/post/new')} />
            {postError ? <Text style={[type.small, { color: colors.primary }]}>{postError}</Text> : null}
            {posts.length ? posts.map((p) => (
              <PostCard key={p.id} post={p} onDelete={() => removePost(p)} />
            )) : (
              <EmptyState icon="create-outline" title="Aucun récit" text="Racontez un voyage, avec vos photos et vos bonnes adresses." />
            )}
          </View>
        ) : continents.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {continents.map((c) => (
              <Pressable key={c.continent} accessibilityRole="link" accessibilityLabel={`Voir les voyages d’${t.continents[c.continent]}`}
                onPress={() => router.push({ pathname: '/saved-continent', params: { continent: c.continent } })} style={{ width: '48%' }}>
                <Scene scene={CONTINENT_SCENE[c.continent] ?? null} height={140} radius={20} title={t.continents[c.continent]} fallbackSeed={c.continent}>
                  <Shade>
                    <Text style={{ color: '#FFFFFF', fontFamily: fonts.display, fontSize: 18 }}>{t.continents[c.continent]}</Text>
                    <Text style={{ color: '#FFFFFF', fontFamily: fonts.medium, fontSize: 12 }}>{c.trip_count} voyage{c.trip_count > 1 ? 's' : ''}</Text>
                  </Shade>
                </Scene>
              </Pressable>
            ))}
          </View>
        ) : (
          <EmptyState icon="heart-outline" title="Rien d’enregistré" text="Touchez ♡ sur un voyage : il sera classé ici par continent." />
        )}
      </View>

      <Button label="Se déconnecter" variant="ghost" onPress={signOut} style={{ marginTop: space.xl }} />
    </Screen>
  );
}
