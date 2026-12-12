import { useEventListener } from 'expo';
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
 * Le clip n'est donc joué qu'une fois connecté et arrivé dans l'appli (une fois par lancement).
 * « Passer » à tout moment ; à la fin, un toucher (ou 2 secondes) ouvre l'appli.
 * « after » (la visite de Tripy) n'apparaît qu'une fois le clip terminé.
 */
let playedThisLaunch = false;
const CLIP = require('../assets/intro.mp4');

export function IntroClip({ children, after }: { children: ReactNode; after?: ReactNode }) {
  const { session } = useAuth();
  const segments = useSegments();
  const [done, setDone] = useState(() => playedThisLaunch);
  const ready = !!session && (segments[0] ?? '') === '(tabs)';
  return (
    <View style={{ flex: 1 }}>
      {children}
      {!done && ready ? (
        <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}>
          <Clip onDone={() => { playedThisLaunch = true; setDone(true); }} />
        </View>
      ) : null}
      {done ? after : null}
    </View>
  );
}

function Clip({ onDone }: { onDone: () => void }) {
  const insets = useSafeAreaInsets();
  const [ended, setEnded] = useState(false);
  const done = useRef(false);
  const finish = () => { if (!done.current) { done.current = true; onDone(); } };

  // Le clip contient la voix off : on essaie d'abord AVEC le son. Si le téléphone bloque le son
  // (fréquent sur iPhone sans toucher l'écran), on rejoue sans le son et on propose « Activer le son ».
  const [muted, setMuted] = useState(false);
  const player = useVideoPlayer(CLIP, (p) => {
    p.muted = false;
    p.loop = false;
    p.play();
  });
  // Sur le web, la vidéo n'existe qu'une fois affichée : on relance la lecture après l'affichage.
  useEffect(() => {
    const go = () => { try { player.play(); } catch { /* lecture refusée */ } };
    const a = setTimeout(go, 50);
    const b = setTimeout(() => {
      if (!player.playing) { player.muted = true; setMuted(true); go(); }
    }, 700);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, [player]);
  function soundOn() {
    player.muted = false; setMuted(false);
    player.currentTime = 0; // la voix suit les images : on reprend au début
    player.play();
  }
  useEventListener(player, 'playToEnd', () => setEnded(true));
  useEventListener(player, 'statusChange', ({ status }) => { if (status === 'error') finish(); });

  // Filets de sécurité : si la vidéo ne démarre pas (lecture bloquée), on n'attend pas.
  useEffect(() => {
    const t = setTimeout(() => { if (!player.playing && player.currentTime < 0.2) finish(); }, 3500);
    const max = setTimeout(finish, 14000);
    return () => { clearTimeout(t); clearTimeout(max); };
  }, [player]);
  useEffect(() => { if (!ended) return; const t = setTimeout(finish, 2500); return () => clearTimeout(t); }, [ended]);

  return (
    <Pressable style={{ flex: 1, backgroundColor: '#FFFBF5' }} onPress={ended ? finish : undefined}
      accessibilityLabel="Vidéo de présentation de Triply" accessibilityHint={ended ? 'Touchez pour ouvrir Triply' : undefined}>
      <VideoView player={player} style={{ flex: 1 }} contentFit="cover" nativeControls={false} playsInline
        allowsPictureInPicture={false} pointerEvents="none" />
      {muted && !ended ? (
        <Pressable onPress={soundOn} accessibilityRole="button" accessibilityLabel="Activer le son"
          style={{ position: 'absolute', bottom: insets.bottom + 28, alignSelf: 'center', backgroundColor: 'rgba(20,33,61,0.8)', paddingHorizontal: 20, paddingVertical: 12, borderRadius: 999 }}>
          <Text style={{ color: '#fff', fontFamily: fonts.bold, fontSize: 16 }}>🔊  Activer le son</Text>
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
