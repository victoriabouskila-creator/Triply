import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { TRIP_SELECT, TripCard } from '@/components/TripCard';
import { Avatar, Button, Card, EmptyState, styles } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { colors, space, type } from '@/lib/theme';
import type { Post, Trip } from '@/lib/types';

// Fil d'inspiration : UNIQUEMENT des données réelles, filtrées par la base
// (la base ne renvoie que ce que l'utilisateur a le droit de voir).
export default function Home() {
  const { session, profile } = useAuth();
  const router = useRouter();
  const [posts, setPosts] = useState<Post[]>([]);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const me = session?.user.id;
    if (!me) return;
    const [p, t] = await Promise.all([
      supabase.from('posts')
        .select('id, author_id, trip_id, body, visibility, created_at, author:profiles!posts_author_id_fkey(id, username, display_name, avatar_path, updated_at)')
        .neq('author_id', me).order('created_at', { ascending: false }).limit(30),
      supabase.from('trips').select(TRIP_SELECT)
        .neq('owner_id', me).neq('status', 'draft').order('created_at', { ascending: false }).limit(20),
    ]);
    setPosts((p.data as unknown as Post[]) ?? []);
    setTrips((t.data as unknown as Trip[]) ?? []);
  }, [session]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const empty = posts.length === 0 && trips.length === 0;
  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
      >
        <Text style={type.title} accessibilityRole="header">Bonjour {profile?.display_name ?? ''}</Text>
        <Text style={[type.body, { color: colors.muted, marginBottom: space.lg }]}>Les voyages de vos amis et des voyageurs que vous suivez.</Text>

        {empty ? (
          <EmptyState
            title="Votre fil est vide pour l’instant"
            text="Ajoutez des amis pour découvrir leurs voyages et leurs adresses."
            action={<Button label="Trouver des amis" onPress={() => router.push('/explore')} />}
          />
        ) : null}

        {posts.map((p) => (
          <Card key={p.id}>
            <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: space.sm }}>
              <Avatar path={p.author?.avatar_path} name={p.author?.display_name ?? '?'} size={36} />
              <View style={{ marginLeft: space.sm }}>
                <Text style={type.label}>{p.author?.display_name}</Text>
                <Text style={type.small}>{new Date(p.created_at).toLocaleDateString('fr-FR')}</Text>
              </View>
            </View>
            <Text style={type.body} numberOfLines={6}>{p.body}</Text>
          </Card>
        ))}

        {trips.length ? <Text style={[type.h2, { marginVertical: space.md }]}>Voyages récents</Text> : null}
        {trips.map((t) => <TripCard key={t.id} trip={t} showOwner />)}
      </ScrollView>
    </SafeAreaView>
  );
}
