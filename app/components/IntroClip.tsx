import { useEventListener } from 'expo';
import { useVideoPlayer, VideoView } from 'expo-video';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fonts } from '@/lib/theme';

/*
 * Petit clip d'ouverture (Paris, Tokyo, Sydney… puis « On part ensemble ? »).
 * Joué une fois à chaque lancement de l'appli. « Passer » à tout moment ;
 * à la fin, un toucher n'importe où (ou 2 secondes d'attente) ouvre l'appli.
 */
let playedThisLaunch = false;
const CLIP = require('../assets/intro.mp4');

export function IntroClip({ children }: { children: ReactNode }) {
  const [show, setShow] = useState(() => !playedThisLaunch);
  if (!show) return <>{children}</>;
  return (
    <View style={{ flex: 1 }}>
      <Clip onDone={() => { playedThisLaunch = true; setShow(false); }} />
    </View>
  );
}

function Clip({ onDone }: { onDone: () => void }) {
  const insets = useSafeAreaInsets();
  const [ended, setEnded] = useState(false);
  const done = useRef(false);
  const finish = () => { if (!done.current) { done.current = true; onDone(); } };

  const player = useVideoPlayer(CLIP, (p) => {
    p.muted = true;
    p.loop = false;
    p.play();
  });
  // Sur le web, la vidéo n'existe qu'une fois affichée : on relance la lecture après l'affichage.
  useEffect(() => {
    const go = () => { try { player.muted = true; player.play(); } catch { /* lecture refusée */ } };
    const a = setTimeout(go, 50); const b = setTimeout(go, 600);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, [player]);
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
      {!ended ? (
        <Pressable onPress={finish} accessibilityRole="button" accessibilityLabel="Passer la vidéo"
          style={{ position: 'absolute', top: insets.top + 12, right: 16, backgroundColor: 'rgba(20,33,61,0.55)', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999 }}>
          <Text style={{ color: '#fff', fontFamily: fonts.semibold, fontSize: 14 }}>Passer</Text>
        </Pressable>
      ) : null}
    </Pressable>
  );
}
