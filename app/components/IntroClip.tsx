import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEventListener } from 'expo';
import { Image } from 'expo-image';
import { MASCOT, MASCOT_NAME } from '@/lib/mascot';
import { useVideoPlayer, VideoView } from 'expo-video';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useSegments } from 'expo-router';
import { useAuth } from '@/lib/auth';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fonts } from '@/lib/theme';

/*
 * Petit clip d'ouverture (Paris, Tokyo, Sydney… puis « On part ensemble ? »).
 * Ordre voulu : page d'installation → connexion → clip → visite de Tripy.
 * Le clip n'est donc joué qu'une fois connecté et arrivé dans l'appli, et une seule fois par appareil
 * (une fois vu ou passé, il ne revient plus).
 * « Passer » à tout moment ; à la fin, un toucher (ou 2 secondes) ouvre l'appli.
 * « after » (la visite de Tripy) n'apparaît qu'une fois le clip terminé.
 */
let playedThisLaunch = false;
const SEEN_KEY = 'friendtrip:intro:vu';
const CLIP = require('../assets/intro.mp4');

export function IntroClip({ children, after }: { children: ReactNode; after?: ReactNode }) {
  const { session } = useAuth();
  const segments = useSegments();
  // null = on ne sait pas encore (lecture du stockage en cours) : on n'affiche rien.
  const [done, setDone] = useState<boolean | null>(() => (playedThisLaunch ? true : null));
  useEffect(() => {
    if (done !== null) return;
    AsyncStorage.getItem(SEEN_KEY).then((v) => setDone(!!v)).catch(() => setDone(false));
  }, [done]);
  const ready = !!session && (segments[0] ?? '') === '(tabs)';
  return (
    <View style={{ flex: 1 }}>
      {children}
      {done === false && ready ? (
        <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}>
          <Clip onDone={() => {
            playedThisLaunch = true; setDone(true);
            AsyncStorage.setItem(SEEN_KEY, new Date().toISOString()).catch(() => null);
          }} />
        </View>
      ) : null}
      {done === true ? after : null}
    </View>
  );
}

function Clip({ onDone }: { onDone: () => void }) {
  const insets = useSafeAreaInsets();
  const [ended, setEnded] = useState(false);
  // trying : on tente de lancer avec le son ; needTap : le navigateur exige un toucher ; playing : en lecture.
  const [phase, setPhase] = useState<'trying' | 'needTap' | 'playing'>('trying');
  const done = useRef(false);
  const finish = () => { if (!done.current) { done.current = true; onDone(); } };

  // Le son est TOUJOURS activé. Les navigateurs interdisent le son sans toucher préalable :
  // dans ce cas on n'affiche pas la vidéo muette, mais un écran « ▶ Découvrir FriendTrip »
  // dont le toucher lance la vidéo avec le son.
  const player = useVideoPlayer(CLIP, (p) => {
    p.muted = false;
    p.loop = false;
    p.play();
  });
  useEffect(() => {
    const go = () => { try { player.play(); } catch { /* lecture refusée */ } };
    const a = setTimeout(go, 50);
    const b = setTimeout(() => {
      if (player.playing) setPhase('playing');
      else { player.pause(); player.currentTime = 0; setPhase('needTap'); }
    }, 800);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, [player]);
  function start() {
    player.muted = false;
    player.currentTime = 0;
    player.play(); // appelé pendant le toucher : le son est autorisé
    setPhase('playing');
  }
  useEventListener(player, 'playToEnd', () => setEnded(true));
  useEventListener(player, 'statusChange', ({ status }) => { if (status === 'error') finish(); });

  // Filet de sécurité : une fois la lecture lancée, on ne reste jamais bloqué plus de 16 s.
  useEffect(() => {
    if (phase !== 'playing') return;
    const max = setTimeout(finish, 16000);
    return () => clearTimeout(max);
  }, [phase]);
  useEffect(() => { if (!ended) return; const t = setTimeout(finish, 2500); return () => clearTimeout(t); }, [ended]);

  return (
    <Pressable style={{ flex: 1, backgroundColor: '#FFFBF5' }} onPress={ended ? finish : undefined}
      accessibilityLabel="Vidéo de présentation de FriendTrip" accessibilityHint={ended ? 'Touchez pour ouvrir FriendTrip' : undefined}>
      <VideoView player={player} style={{ flex: 1 }} contentFit="cover" nativeControls={false} playsInline
        allowsPictureInPicture={false} pointerEvents="none" />
      {phase === 'needTap' ? (
        <Pressable onPress={start} accessibilityRole="button" accessibilityLabel="Lancer la vidéo de présentation avec le son"
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: '#FFFBF5', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
          <Text style={{ fontFamily: fonts.display, fontSize: 44, letterSpacing: -1.5, color: '#14213D' }}>friend<Text style={{ color: '#F2542D' }}>trip</Text></Text>
          <Image source={MASCOT.salut} style={{ width: 200, height: 200, marginVertical: 16 }} contentFit="contain" accessibilityLabel={MASCOT_NAME} />
          <View style={{ backgroundColor: '#D2371A', borderRadius: 999, paddingVertical: 16, paddingHorizontal: 30, flexDirection: 'row', alignItems: 'center', gap: 10, boxShadow: '0 8px 24px rgba(210,55,26,0.35)' }}>
            <Text style={{ color: '#fff', fontSize: 18 }}>▶</Text>
            <Text style={{ color: '#fff', fontFamily: fonts.bold, fontSize: 18 }}>Découvrir FriendTrip</Text>
          </View>
          <Text style={{ fontFamily: fonts.medium, fontSize: 14, color: '#4A5470', marginTop: 14 }}>🔊 Monte le son</Text>
        </Pressable>
      ) : null}
      {!ended ? (
        <Pressable onPress={finish} accessibilityRole="button" accessibilityLabel="Passer la vidéo"
          style={{ position: 'absolute', top: insets.top + 12, right: 16, backgroundColor: 'rgba(20,33,61,0.55)', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999 }}>
          <Text style={{ color: '#fff', fontFamily: fonts.semibold, fontSize: 14 }}>Passer</Text>
        </Pressable>
      ) : null}
    </Pressable>
  );
}
