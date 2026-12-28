import Ionicons from '@expo/vector-icons/Ionicons';
import { useEvent, useEventListener } from 'expo';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Easing, Linking, Modal, PanResponder, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Avatar } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { mapsSearchUrl } from '@/lib/livecoords';
import {
  deleteStory, listStoryGroups, markStorySeen, PHOTO_SECONDS, storyUrls, storyViewers, timeAgo, type Story, type StoryGroup,
} from '@/lib/stories';
import { colors, fonts, space } from '@/lib/theme';

// Lecteur de stories plein écran, comme Instagram :
// - toucher à droite : story suivante ; à gauche (1/3 de l'écran) : précédente ;
// - garder le doigt appuyé : pause (l'interface se cache) ;
// - glisser à gauche / à droite : ami suivant / précédent ;
// - glisser vers le bas : fermer ;
// - la lecture reprend à la première story pas encore vue ; à la fin, on passe à l'ami suivant.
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
  const [held, setHeld] = useState(false);
  const [moving, setMoving] = useState(false);
  const [width, setWidth] = useState(390);
  const tx = useRef(new Animated.Value(0)).current;
  const ty = useRef(new Animated.Value(0)).current;

  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

  useEffect(() => {
    if (!me) return;
    listStoryGroups(me).then(async (list) => {
      // Même ordre que le bandeau : on ouvre sur la personne choisie, et on peut glisser vers les autres
      // (mes propres stories ne sont lues que si on les choisit).
      const ordered = id === me ? list.filter((x) => x.author.id === me) : list.filter((x) => x.author.id !== me);
      const start = Math.max(0, ordered.findIndex((x) => x.author.id === id));
      setGroups(ordered);
      setG(start);
      setS(ordered[start]?.firstUnseen ?? 0);
      setUrls(await storyUrls(ordered.flatMap((x) => x.stories.map((st) => st.media_path))));
    });
  }, [id, me]);

  const group = groups?.[g];
  const story = group?.stories[s];
  const mine = !!story && story.author_id === me;
  const paused = held || moving || !!viewers;

  // « J'aime » sur la story affichée (une seule fois par personne).
  const [liked, setLiked] = useState(false);
  useEffect(() => {
    setLiked(false);
    if (!story || !me || mine) return;
    (async () => {
      try {
        const { data } = await supabase.from('story_likes').select('story_id').eq('story_id', story.id).eq('user_id', me).maybeSingle();
        setLiked(!!data);
      } catch { /* pas bloquant */ }
    })();
  }, [story?.id, me, mine]);
  async function toggleLike() {
    if (!story || !me || mine) return;
    const was = liked;
    setLiked(!was);
    const { error } = was
      ? await supabase.from('story_likes').delete().eq('story_id', story.id).eq('user_id', me)
      : await supabase.from('story_likes').insert({ story_id: story.id, user_id: me });
    if (error) setLiked(was);
  }

  useEffect(() => {
    setProgress(0);
    if (story && me && !mine) markStorySeen(story.id, me).catch(() => null);
  }, [story, me, mine]);

  // Précharge les photos qui suivent, pour un défilement sans attente.
  useEffect(() => {
    if (!groups || !group) return;
    const nextOnes = [group.stories[s + 1], groups[g + 1]?.stories[groups[g + 1]!.firstUnseen]].filter(Boolean) as Story[];
    const list = nextOnes.filter((x) => x.media_type === 'photo').map((x) => urls[x.media_path]).filter(Boolean) as string[];
    if (list.length) Image.prefetch(list).catch(() => null);
  }, [groups, group, g, s, urls]);

  // Changement d'ami avec glissement de page.
  const goGroup = useCallback((dir: 1 | -1) => {
    if (!groups) return;
    const target = g + dir;
    if (target < 0) { Animated.spring(tx, { toValue: 0, useNativeDriver: false }).start(); return; }
    if (target >= groups.length) { close(); return; }
    setMoving(true);
    Animated.timing(tx, { toValue: -dir * width, duration: 180, easing: Easing.out(Easing.quad), useNativeDriver: false }).start(() => {
      setG(target);
      setS(dir === 1 ? groups[target]!.firstUnseen : 0);
      tx.setValue(dir * width * 0.35);
      Animated.timing(tx, { toValue: 0, duration: 200, easing: Easing.out(Easing.quad), useNativeDriver: false }).start(() => setMoving(false));
    });
  }, [groups, g, width, tx]);

  const next = useCallback(() => {
    if (!groups || !group) return;
    if (s + 1 < group.stories.length) setS(s + 1);
    else goGroup(1);
  }, [groups, group, s, goGroup]);
  const prev = useCallback(() => {
    if (s > 0) setS(s - 1);
    else if (g > 0) goGroup(-1);
    else setProgress(0);
  }, [s, g, goGroup]);

  // Un seul « capteur » plein écran : toucher, appui long et glissements.
  const latest = useRef({ next, prev, goGroup, width });
  latest.current = { next, prev, goGroup, width };
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const holding = useRef(false);
  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: (_, gs) => Math.abs(gs.dx) > 8 || Math.abs(gs.dy) > 8,
    onPanResponderGrant: () => {
      holding.current = false;
      holdTimer.current = setTimeout(() => { holding.current = true; setHeld(true); }, 220);
    },
    onPanResponderMove: (_, gs) => {
      if (Math.abs(gs.dx) > 10 || Math.abs(gs.dy) > 10) {
        if (holdTimer.current) { clearTimeout(holdTimer.current); holdTimer.current = null; }
        setHeld(true);
      }
      if (Math.abs(gs.dx) > Math.abs(gs.dy)) tx.setValue(gs.dx);
      else if (gs.dy > 0) ty.setValue(gs.dy);
    },
    onPanResponderRelease: (e, gs) => {
      if (holdTimer.current) { clearTimeout(holdTimer.current); holdTimer.current = null; }
      const { next: n, prev: p, goGroup: go, width: w } = latest.current;
      const moved = Math.abs(gs.dx) > 10 || Math.abs(gs.dy) > 10;
      setHeld(false);
      if (!moved) {
        if (holding.current) { holding.current = false; return; } // fin de l'appui long : on reprend
        const x = (e.nativeEvent as { locationX?: number }).locationX ?? w;
        if (x < w / 3) p(); else n();
        return;
      }
      if (Math.abs(gs.dx) > Math.abs(gs.dy)) {
        if (gs.dx < -w * 0.22 || gs.vx < -0.5) go(1);
        else if (gs.dx > w * 0.22 || gs.vx > 0.5) go(-1);
        else Animated.spring(tx, { toValue: 0, useNativeDriver: false }).start();
      } else if (gs.dy > 120 || gs.vy > 0.8) {
        Animated.timing(ty, { toValue: 900, duration: 180, useNativeDriver: false }).start(() => close());
      } else {
        Animated.spring(ty, { toValue: 0, useNativeDriver: false }).start();
      }
    },
    onPanResponderTerminate: () => {
      if (holdTimer.current) clearTimeout(holdTimer.current);
      setHeld(false);
      Animated.spring(tx, { toValue: 0, useNativeDriver: false }).start();
      Animated.spring(ty, { toValue: 0, useNativeDriver: false }).start();
    },
  }), [tx, ty]);

  // Clavier (ordinateur) : flèches, Échap pour fermer, espace pour pause.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') latest.current.next();
      else if (e.key === 'ArrowLeft') latest.current.prev();
      else if (e.key === 'Escape') close();
      else if (e.key === ' ') { e.preventDefault(); setHeld((h) => !h); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (groups && !groups.length) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: '#000', alignItems: 'center', justifyContent: 'center', padding: space.xl }}>
        <Text style={{ color: '#FFF', fontFamily: fonts.semibold, fontSize: 16, textAlign: 'center' }}>Cette story n’est plus disponible.</Text>
        <Pressable accessibilityRole="button" onPress={close} style={{ marginTop: space.lg, padding: space.md }}><Text style={{ color: '#FFF', fontFamily: fonts.bold }}>Fermer</Text></Pressable>
      </SafeAreaView>
    );
  }

  const url = story ? urls[story.media_path] : undefined;

  const scale = ty.interpolate({ inputRange: [0, 600], outputRange: [1, 0.85], extrapolate: 'clamp' });
  return (
    <View style={{ flex: 1, backgroundColor: '#000' }} onLayout={(e) => setWidth(e.nativeEvent.layout.width || 390)}>
    <Animated.View style={{ flex: 1, overflow: 'hidden', borderRadius: moving || held ? 12 : 0, transform: [{ translateX: tx }, { translateY: ty }, { scale }] }}>
      {story && url ? (
        story.media_type === 'video'
          ? <VideoStory key={story.id} url={url} muted={muted} paused={paused} onProgress={setProgress} onEnd={next} />
          : <PhotoStory key={story.id} url={url} paused={paused} onProgress={setProgress} onEnd={next} />
      ) : (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color="#FFF" /></View>
      )}

      {/* Capteur plein écran : toucher, appui long (pause), glissements */}
      <View {...pan.panHandlers} style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }}
        accessible accessibilityRole="adjustable" accessibilityLabel="Story : touchez à droite pour la suivante, à gauche pour la précédente"
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => (e.nativeEvent.actionName === 'increment' ? next() : prev())} />

      <SafeAreaView edges={['top']} style={{ position: 'absolute', top: 0, left: 0, right: 0, opacity: held ? 0 : 1 }} pointerEvents="box-none">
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
        <SafeAreaView edges={['bottom']} style={{ position: 'absolute', bottom: 0, left: 0, right: 0, padding: space.lg, gap: space.sm, opacity: held ? 0 : 1 }} pointerEvents="box-none">
          {story.caption ? (
            <Text style={{ color: '#FFF', fontFamily: fonts.semibold, fontSize: 16, textShadowColor: 'rgba(0,0,0,0.6)', textShadowRadius: 6 }} pointerEvents="none">{story.caption}</Text>
          ) : null}
          {story.place_name ? <PlaceTag story={story} /> : null}
          {story.trip_id ? (
            <Pressable accessibilityRole="link" onPress={() => router.push(`/trip/${story.trip_id}`)} style={{ alignSelf: 'flex-start', paddingVertical: 6 }}>
              <Text style={{ color: '#FFF', fontFamily: fonts.bold, fontSize: 14, textDecorationLine: 'underline' }}>Voir le voyage</Text>
            </Pressable>
          ) : null}
          {!mine ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.lg }}>
              <Pressable accessibilityRole="button" accessibilityLabel={liked ? 'Retirer le j’aime' : 'J’aime cette story'} accessibilityState={{ selected: liked }}
                onPress={toggleLike} hitSlop={8} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name={liked ? 'heart' : 'heart-outline'} size={28} color={liked ? colors.primary : '#FFF'} />
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel="Envoyer cette story à un ami"
                onPress={() => router.push({ pathname: '/messages/new', params: { story: story.id } })} hitSlop={8}
                style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name="paper-plane-outline" size={26} color="#FFF" />
              </Pressable>
            </View>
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

    </Animated.View>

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
  // Une seule fin par vidéo : soit l'événement de fin, soit le temps atteint (plus fiable sur le web).
  const done = useRef(false);
  useEffect(() => { done.current = false; }, [url]);
  const finish = useCallback(() => { if (!done.current) { done.current = true; onEnd(); } }, [onEnd]);
  useEventListener(player, 'playToEnd', finish);
  useEffect(() => { if (player.duration > 0 && (t?.currentTime ?? 0) >= player.duration - 0.2) finish(); }, [t, player, finish]);
  useEffect(() => { player.muted = muted; }, [muted, player]);
  useEffect(() => { if (paused) player.pause(); else player.play(); }, [paused, player]);
  useEffect(() => { if (player.duration > 0) onProgress(Math.min(1, (t?.currentTime ?? 0) / player.duration)); }, [t, player, onProgress]);
  // La vidéo s'adapte à l'écran (cadre fixe, rognée si besoin), l'écran ne grandit pas avec elle.
  return (
    <View style={{ flex: 1, overflow: 'hidden', backgroundColor: '#000' }}>
      <VideoView player={player} style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' }} contentFit="cover" nativeControls={false} />
    </View>
  );
}

function PhotoStory({ url, paused, onProgress, onEnd }: { url: string; paused: boolean; onProgress: (p: number) => void; onEnd: () => void }) {
  const elapsed = useRef(0);
  const [loaded, setLoaded] = useState(false);
  const cb = useRef({ onProgress, onEnd });
  cb.current = { onProgress, onEnd };
  useEffect(() => {
    if (paused || !loaded) return;
    const step = 100;
    const timer = setInterval(() => {
      elapsed.current += step;
      cb.current.onProgress(Math.min(1, elapsed.current / (PHOTO_SECONDS * 1000)));
      if (elapsed.current >= PHOTO_SECONDS * 1000) { clearInterval(timer); cb.current.onEnd(); }
    }, step);
    return () => clearInterval(timer);
  }, [paused, loaded]);
  return (
    <View style={{ flex: 1 }}>
      <Image source={{ uri: url }} style={{ flex: 1 }} contentFit="cover" transition={120} cachePolicy="memory-disk" onLoad={() => setLoaded(true)} onError={() => setLoaded(true)} />
      {!loaded ? <View style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color="#FFF" /></View> : null}
    </View>
  );
}
