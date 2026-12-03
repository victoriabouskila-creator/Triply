import Ionicons from '@expo/vector-icons/Ionicons';
import { useEvent, useEventListener } from 'expo';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Modal, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Avatar } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { mapsSearchUrl } from '@/lib/livecoords';
import {
  deleteStory, listStoryGroups, markStorySeen, PHOTO_SECONDS, storyUrls, storyViewers, timeAgo, type Story, type StoryGroup,
} from '@/lib/stories';
import { colors, fonts, space } from '@/lib/theme';

// Lecteur de stories plein écran. Toucher à droite : suivante ; à gauche : précédente.
// Après les stories d'un ami, on passe automatiquement à l'ami suivant.
export default function StoryViewer() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useAuth();
  const me = session?.user.id;
  const router = useRouter();
  const [groups, setGroups] = useState<StoryGroup[] | null>(null);
  const [g, setG] = useState(0);
  const [s, setS] = useState(0);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [progress, setProgress] = useState(0);
  const [muted, setMuted] = useState(false);
  const [viewers, setViewers] = useState<{ id: string; display_name: string; avatar_path: string | null }[] | null>(null);

  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

  useEffect(() => {
    if (!me) return;
    listStoryGroups(me).then(async (list) => {
      // On commence par la personne choisie, puis les suivantes (les miennes ne sont lues que si on les choisit).
      const start = Math.max(0, list.findIndex((x) => x.author.id === id));
      const ordered = id === me ? list.slice(start, start + 1) : list.slice(start).filter((x) => x.author.id !== me);
      setGroups(ordered);
      setUrls(await storyUrls(ordered.flatMap((x) => x.stories.map((st) => st.media_path))));
    });
  }, [id, me]);

  const group = groups?.[g];
  const story = group?.stories[s];
  const mine = !!story && story.author_id === me;

  useEffect(() => {
    setProgress(0);
    if (story && me && !mine) markStorySeen(story.id, me).catch(() => null);
  }, [story, me, mine]);

  function next() {
    if (!groups || !group) return;
    if (s + 1 < group.stories.length) setS(s + 1);
    else if (g + 1 < groups.length) { setG(g + 1); setS(0); }
    else close();
  }
  function prev() {
    if (s > 0) setS(s - 1);
    else if (g > 0) { const pg = groups![g - 1]; setG(g - 1); setS(pg.stories.length - 1); }
    else setProgress(0);
  }

  if (groups && !groups.length) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: '#000', alignItems: 'center', justifyContent: 'center', padding: space.xl }}>
        <Text style={{ color: '#FFF', fontFamily: fonts.semibold, fontSize: 16, textAlign: 'center' }}>Cette story n’est plus disponible.</Text>
        <Pressable accessibilityRole="button" onPress={close} style={{ marginTop: space.lg, padding: space.md }}><Text style={{ color: '#FFF', fontFamily: fonts.bold }}>Fermer</Text></Pressable>
      </SafeAreaView>
    );
  }

  const url = story ? urls[story.media_path] : undefined;

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      {story && url ? (
        story.media_type === 'video'
          ? <VideoStory key={story.id} url={url} muted={muted} paused={!!viewers} onProgress={setProgress} onEnd={next} />
          : <PhotoStory key={story.id} url={url} paused={!!viewers} onProgress={setProgress} onEnd={next} />
      ) : (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color="#FFF" /></View>
      )}

      {/* Zones de toucher : précédente / suivante */}
      <View style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, flexDirection: 'row' }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Story précédente" onPress={prev} style={{ flex: 1 }} />
        <Pressable accessibilityRole="button" accessibilityLabel="Story suivante" onPress={next} style={{ flex: 2 }} />
      </View>

      <SafeAreaView edges={['top']} style={{ position: 'absolute', top: 0, left: 0, right: 0 }} pointerEvents="box-none">
        <View style={{ flexDirection: 'row', gap: 4, paddingHorizontal: space.sm, paddingTop: space.sm }} pointerEvents="none">
          {group?.stories.map((st, i) => (
            <View key={st.id} style={{ flex: 1, height: 3, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.35)', overflow: 'hidden' }}>
              <View style={{ height: 3, backgroundColor: '#FFF', width: `${i < s ? 100 : i === s ? Math.round(progress * 100) : 0}%` }} />
            </View>
          ))}
        </View>
        {group ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.md, paddingTop: space.sm, gap: space.sm }}>
            <Pressable accessibilityRole="link" accessibilityLabel={`Profil de ${group.author.display_name}`}
              onPress={() => router.push(mine ? '/profile' : `/user/${group.author.id}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, flex: 1 }}>
              <Avatar path={group.author.avatar_path} name={group.author.display_name} size={34} />
              <View style={{ flex: 1 }}>
                <Text numberOfLines={1} style={{ color: '#FFF', fontFamily: fonts.semibold, fontSize: 14 }}>{mine ? 'Votre story' : group.author.display_name}</Text>
                {story ? <Text style={{ color: 'rgba(255,255,255,0.85)', fontFamily: fonts.body, fontSize: 12 }}>{timeAgo(story.created_at)}</Text> : null}
              </View>
            </Pressable>
            {story?.media_type === 'video' ? (
              <IconBtn icon={muted ? 'volume-mute' : 'volume-high'} label={muted ? 'Activer le son' : 'Couper le son'} onPress={() => setMuted((m) => !m)} />
            ) : null}
            <IconBtn icon="close" label="Fermer" onPress={close} />
          </View>
        ) : null}
      </SafeAreaView>

      {story ? (
        <SafeAreaView edges={['bottom']} style={{ position: 'absolute', bottom: 0, left: 0, right: 0, padding: space.lg, gap: space.sm }} pointerEvents="box-none">
          {story.caption ? (
            <Text style={{ color: '#FFF', fontFamily: fonts.semibold, fontSize: 16, textShadowColor: 'rgba(0,0,0,0.6)', textShadowRadius: 6 }} pointerEvents="none">{story.caption}</Text>
          ) : null}
          {story.place_name ? <PlaceTag story={story} /> : null}
          {story.trip_id ? (
            <Pressable accessibilityRole="link" onPress={() => router.push(`/trip/${story.trip_id}`)} style={{ alignSelf: 'flex-start', paddingVertical: 6 }}>
              <Text style={{ color: '#FFF', fontFamily: fonts.bold, fontSize: 14, textDecorationLine: 'underline' }}>Voir le voyage</Text>
            </Pressable>
          ) : null}
          {mine ? (
            <View style={{ flexDirection: 'row', gap: space.md }}>
              <Pressable accessibilityRole="button" onPress={async () => setViewers(await storyViewers(story.id))}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 8 }}>
                <Ionicons name="eye-outline" size={20} color="#FFF" />
                <Text style={{ color: '#FFF', fontFamily: fonts.bold, fontSize: 14 }}>Vu par…</Text>
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel="Supprimer cette story"
                onPress={async () => { await deleteStory(story); close(); }}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 8 }}>
                <Ionicons name="trash-outline" size={20} color="#FFF" />
                <Text style={{ color: '#FFF', fontFamily: fonts.bold, fontSize: 14 }}>Supprimer</Text>
              </Pressable>
            </View>
          ) : null}
        </SafeAreaView>
      ) : null}

      <Modal visible={!!viewers} transparent animationType="slide" onRequestClose={() => setViewers(null)}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' }} onPress={() => setViewers(null)} accessibilityLabel="Fermer" />
        <View style={{ backgroundColor: colors.card, borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: space.lg, maxHeight: '60%' }}>
          <Text style={{ fontFamily: fonts.display, fontSize: 18, color: colors.ink, marginBottom: space.sm }}>
            {viewers?.length ? `Vu par ${viewers.length} personne${viewers.length > 1 ? 's' : ''}` : 'Personne ne l’a encore vue'}
          </Text>
          <ScrollView>
            {viewers?.map((v) => (
              <View key={v.id} style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: 6 }}>
                <Avatar path={v.avatar_path} name={v.display_name} size={32} />
                <Text style={{ fontFamily: fonts.medium, fontSize: 15, color: colors.ink }}>{v.display_name}</Text>
              </View>
            ))}
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

function PlaceTag({ story }: { story: Story }) {
  const text = [story.place_name, story.place_address].filter(Boolean).join(', ');
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={`Lieu : ${text}. Ouvrir dans les cartes`}
      onPress={() => Linking.openURL(mapsSearchUrl(text, Platform.OS === 'ios'))}
      style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(255,255,255,0.92)', borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 }}>
      <Ionicons name="location" size={16} color={colors.primary} />
      <Text numberOfLines={1} style={{ fontFamily: fonts.bold, fontSize: 14, color: colors.ink, maxWidth: 260 }}>{text}</Text>
    </Pressable>
  );
}

function IconBtn({ icon, label, onPress }: { icon: React.ComponentProps<typeof Ionicons>['name']; label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={8}
      style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name={icon} size={24} color="#FFF" />
    </Pressable>
  );
}

function VideoStory({ url, muted, paused, onProgress, onEnd }: { url: string; muted: boolean; paused: boolean; onProgress: (p: number) => void; onEnd: () => void }) {
  const player = useVideoPlayer(url, (p) => { p.timeUpdateEventInterval = 0.1; p.play(); });
  const t = useEvent(player, 'timeUpdate', { currentTime: 0, currentLiveTimestamp: null, currentOffsetFromLive: null, bufferedPosition: 0 });
  useEventListener(player, 'playToEnd', onEnd);
  useEffect(() => { player.muted = muted; }, [muted, player]);
  useEffect(() => { if (paused) player.pause(); else player.play(); }, [paused, player]);
  useEffect(() => { if (player.duration > 0) onProgress(Math.min(1, (t?.currentTime ?? 0) / player.duration)); }, [t, player, onProgress]);
  return <VideoView player={player} style={{ flex: 1 }} contentFit="cover" nativeControls={false} />;
}

function PhotoStory({ url, paused, onProgress, onEnd }: { url: string; paused: boolean; onProgress: (p: number) => void; onEnd: () => void }) {
  const elapsed = useRef(0);
  const cb = useRef({ onProgress, onEnd });
  cb.current = { onProgress, onEnd };
  useEffect(() => {
    if (paused) return;
    const step = 100;
    const timer = setInterval(() => {
      elapsed.current += step;
      cb.current.onProgress(Math.min(1, elapsed.current / (PHOTO_SECONDS * 1000)));
      if (elapsed.current >= PHOTO_SECONDS * 1000) { clearInterval(timer); cb.current.onEnd(); }
    }, step);
    return () => clearInterval(timer);
  }, [paused]);
  return <Image source={{ uri: url }} style={{ flex: 1 }} contentFit="cover" />;
}
