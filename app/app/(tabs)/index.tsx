import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PostCard } from '@/components/PostCard';
import { ReviewPrompt } from '@/components/ReviewPrompt';
import { PeopleSuggestions } from '@/components/PeopleSuggestions';
import { StoriesBar } from '@/components/StoriesBar';
import { cleanupMyExpiredStories, listStoryGroups, type StoryGroup } from '@/lib/stories';
import { TRIP_SELECT, TripCard } from '@/components/TripCard';
import { Button, Chip, EmptyState, IconButton, styles } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { listFeedPosts, type Post } from '@/lib/posts';
import { unreadCount } from '@/lib/messages';
import { myFollowing, myFriends, pendingCount } from '@/lib/social';
import { supabase } from '@/lib/supabase';
import { colors, fonts, space, type } from '@/lib/theme';
import { needsReview, type Trip } from '@/lib/types';

type Filter = 'all' | 'friends' | 'following' | 'creators';

type FeedItem = { kind: 'trip'; at: string; trip: Trip } | { kind: 'post'; at: string; post: Post };

// Accueil : les récits et les carnets de voyage des amis, des abonnements et des créateurs.
// Uniquement des données réelles, filtrées par la base selon les droits de chacun.
export default function Home() {
  const { session, profile } = useAuth();
  const me = session?.user.id;
  const router = useRouter();
  const [trips, setTrips] = useState<Trip[]>([]);
  const [posts, setPosts] = useState<Post[]>([]);
  const [friends, setFriends] = useState<Set<string>>(new Set());
  const [following, setFollowing] = useState<Set<string>>(new Set());
  const [pending, setPending] = useState(0);
  const [unread, setUnread] = useState(0);
  const [toReview, setToReview] = useState<Trip[]>([]);
  const [stories, setStories] = useState<StoryGroup[]>([]);
  const [filter, setFilter] = useState<Filter>('all');
  const [refreshing, setRefreshing] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const load = useCallback(async () => {
    if (!me) return;
    const [t, f, fo, p, ps, u] = await Promise.all([
      supabase.from('trips').select(TRIP_SELECT).neq('owner_id', me).neq('status', 'draft').order('created_at', { ascending: false }).limit(40),
      myFriends(me), myFollowing(me), pendingCount(me),
      listFeedPosts(me).catch(() => null),
      unreadCount().catch(() => 0),
    ]);
    listStoryGroups(me).then(setStories).catch(() => null);
    cleanupMyExpiredStories(me).catch(() => null);
    // Mes voyages terminés, pas encore notés.
    supabase.from('trips').select('id, title, status, kind, start_date, end_date, reviewed_at').eq('owner_id', me).is('reviewed_at', null).neq('status', 'draft')
      .then(({ data }) => setToReview(((data ?? []) as unknown as Trip[]).filter(needsReview)));
    setTrips((t.data as unknown as Trip[]) ?? []);
    setFriends(new Set(f.map((x) => x.id)));
    setFollowing(new Set(fo.map((x) => x.id)));
    setPending(p);
    setUnread(u);
    if (ps) setPosts(ps);
    setLoaded(true);
  }, [me]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const keep = useCallback((authorId: string, creator?: boolean) => {
    if (filter === 'friends') return friends.has(authorId);
    if (filter === 'following') return following.has(authorId);
    if (filter === 'creators') return !!creator;
    return true;
  }, [filter, friends, following]);

  // Récits et voyages mélangés, du plus récent au plus ancien.
  const feed = useMemo<FeedItem[]>(() => {
    const items: FeedItem[] = [
      ...trips.filter((tr) => keep(tr.owner_id, !!tr.owner?.is_creator)).map((trip) => ({ kind: 'trip' as const, at: trip.created_at, trip })),
      ...posts.filter((p) => keep(p.author_id, !!p.author?.is_creator)).map((post) => ({ kind: 'post' as const, at: post.created_at, post })),
    ];
    return items.sort((a, b) => (a.at < b.at ? 1 : -1));
  }, [trips, posts, keep]);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.feed }]} edges={['top']}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: space.lg, paddingRight: 6, height: 56, backgroundColor: colors.card }}>
        <Text accessibilityRole="header" accessibilityLabel="Triply" style={{ fontFamily: fonts.display, fontSize: 30, letterSpacing: -1, color: colors.ink }}>
          trip<Text style={{ color: colors.coral }}>ly</Text>
        </Text>
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <IconButton icon="create-outline" label="Écrire un récit" onPress={() => router.push('/post/new')} bg={colors.coralSoft} color={colors.coralInk} />
          {/* Amis : les demandes d'amitié en attente s'affichent ici (pastille), et s'ouvrent depuis la page Amis. */}
          <Pressable accessibilityRole="button"
            accessibilityLabel={pending ? `Mes amis, ${pending} demande${pending > 1 ? 's' : ''} en attente` : 'Mes amis'}
            onPress={() => router.push(pending ? '/requests' : '/friends')}
            style={({ pressed }) => ({ alignItems: 'center', width: 40, justifyContent: 'center', height: 40, borderRadius: 20, backgroundColor: colors.lagoonSoft, opacity: pressed ? 0.7 : 1 })}>
            <Ionicons name={pending ? 'person-add-outline' : 'people-outline'} size={22} color={colors.lagoonInk} />
            {pending ? (
              <View style={{ position: 'absolute', top: -2, right: -2, minWidth: 18, height: 18, paddingHorizontal: 4, borderRadius: 9, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: '#FFFFFF', fontFamily: fonts.bold, fontSize: 11 }}>{pending}</Text>
              </View>
            ) : null}
          </Pressable>
          {/* Messages privés entre amis ; pastille = conversations non lues. */}
          <Pressable accessibilityRole="button"
            accessibilityLabel={unread ? `Messages, ${unread} conversation${unread > 1 ? 's' : ''} non lue${unread > 1 ? 's' : ''}` : 'Messages'}
            onPress={() => router.push('/messages')}
            style={({ pressed }) => ({ alignItems: 'center', width: 40, justifyContent: 'center', height: 40, borderRadius: 20, backgroundColor: colors.sunSoft, opacity: pressed ? 0.7 : 1 })}>
            <Ionicons name="chatbubble-ellipses-outline" size={22} color={colors.sunInk} />
            {unread ? (
              <View style={{ position: 'absolute', top: -2, right: -2, minWidth: 18, height: 18, paddingHorizontal: 4, borderRadius: 9, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: '#FFFFFF', fontFamily: fonts.bold, fontSize: 11 }}>{unread}</Text>
              </View>
            ) : null}
          </Pressable>
        </View>
      </View>
      <ScrollView
        contentContainerStyle={{ paddingHorizontal: space.md, paddingBottom: 120 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
      >
        {/* Bandeau des stories, sur fond blanc, bien séparé du fil. */}
        <View style={{ backgroundColor: colors.card, marginHorizontal: -space.md, paddingHorizontal: space.md, paddingTop: space.xs, paddingBottom: space.sm, borderBottomWidth: 1, borderBottomColor: colors.line, marginBottom: space.lg }}>
          {me ? <StoriesBar groups={stories} me={me} myName={profile?.display_name ?? 'Moi'} myAvatar={profile?.avatar_path ?? null} /> : null}
        </View>
        {me && friends.size < 5 ? <PeopleSuggestions me={me} /> : null}
        <Text accessibilityRole="header" style={[type.h2, { marginBottom: space.sm, marginLeft: 4 }]}>Fil d’actualité</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: space.md, paddingHorizontal: 4 }}>
          <Chip label="Pour vous" selected={filter === 'all'} onPress={() => setFilter('all')} />
          <Chip label="Mes amis" selected={filter === 'friends'} onPress={() => setFilter('friends')} />
          <Chip label="Abonnements" selected={filter === 'following'} onPress={() => setFilter('following')} />
          <Chip label="Créateurs" selected={filter === 'creators'} onPress={() => setFilter('creators')} />
        </ScrollView>

        <ReviewPrompt trips={toReview} />
        {loaded && feed.length === 0 ? (
          <EmptyState
            icon="earth-outline"
            title={trips.length || posts.length ? 'Rien dans ce filtre' : 'Les premiers voyages arrivent ici'}
            text={trips.length || posts.length ? 'Essayez un autre filtre.' : 'Vous verrez ici les voyages publics de tous les membres, et ceux de vos amis. Racontez le vôtre pour lancer le mouvement !'}
            action={trips.length || posts.length ? undefined : <Button label="Trouver des amis" icon="people" onPress={() => router.push('/friends')} />}
          />
        ) : null}
        {feed.map((item, i) => (
          <View key={item.kind === 'trip' ? `t-${item.trip.id}` : `p-${item.post.id}`}>
            {item.kind === 'trip' ? <TripCard trip={item.trip} showOwner /> : <PostCard post={item.post} />}
            {/* Quand on a déjà des amis, les suggestions viennent après quelques publications. */}
            {me && friends.size >= 5 && i === 3 ? <PeopleSuggestions me={me} /> : null}
          </View>
        ))}
        {!loaded ? <Text style={[type.small, { textAlign: 'center', marginTop: space.xl }]}>Chargement…</Text> : null}
      </ScrollView>
    </SafeAreaView>
  );
}
