import AsyncStorage from '@react-native-async-storage/async-storage';
import { Image } from 'expo-image';
import { useRouter, useSegments } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/lib/auth';
import { MASCOT, MASCOT_NAME, type MascotPose } from '@/lib/mascot';
import { colors, fonts, radius, space } from '@/lib/theme';

/*
 * Visite guidée par Tripy, juste après le clip d'ouverture (une seule fois par compte,
 * puis à la demande depuis « Modifier le profil »). Tripy se déplace sur l'écran,
 * montre chaque partie de l'appli et explique dans une bulle.
 */
const KEY = (uid: string) => `triply:guide:v2:${uid}`;
const listeners = new Set<() => void>();
/** Rouvre la visite (bouton « Revoir la présentation »). */
export function openMascotGuide() { listeners.forEach((f) => f()); }

// Cible : un onglet du bas (0 à 4), le bouton « + amis » en haut à droite, ou le centre de l'écran.
type Target = { tab: number } | 'friends' | 'center';
export const STEPS: { target: Target; pose: MascotPose; title: string; text: string }[] = [
  { target: 'center', pose: 'salut', title: `Salut, moi c’est ${MASCOT_NAME} !`, text: 'Je te fais visiter FriendTrip en une minute. Suis-moi !' },
  { target: { tab: 0 }, pose: 'montre', title: 'L’accueil', text: 'Les voyages et les stories de tes amis. Touche une story pour la regarder, glisse pour passer à la suivante.' },
  { target: 'friends', pose: 'montre', title: 'Ajouter tes amis', text: 'Ce bouton + sert à retrouver tes amis. Plus tu en as, plus tu découvres de bonnes adresses.' },
  { target: { tab: 2 }, pose: 'souvenir', title: 'Raconter un voyage', text: 'Le gros bouton du milieu : écris ou dicte ton voyage, je range tout jour par jour avec tes photos.' },
  { target: { tab: 3 }, pose: 'carte', title: 'Mes voyages', text: 'Tes carnets, tes adresses notées et la carte. Ajoute les amis partis avec toi : chacun donne son avis.' },
  { target: { tab: 1 }, pose: 'jumelles', title: 'Explorer', text: 'Cherche une ville et retrouve les adresses que tes amis y ont aimées.' },
  { target: { tab: 4 }, pose: 'photo', title: 'Ton profil', text: 'Ta photo ou ton personnage, tes carnets et les voyages gardés avec ♡.' },
  { target: 'center', pose: 'saute', title: 'C’est parti !', text: 'Commence par raconter ton dernier voyage. Je reste dans le coin !' },
];

const TRIPY = 112;

export function MascotGuide() {
  const { session } = useAuth();
  const segments = useSegments();
  const router = useRouter();
  const uid = session?.user.id;
  const [open, setOpen] = useState(false);
  const [i, setI] = useState(0);
  const checked = useRef<string | null>(null);
  const inTabs = (segments[0] ?? '') === '(tabs)';

  useEffect(() => {
    if (!uid || !inTabs || checked.current === uid) return;
    checked.current = uid;
    AsyncStorage.getItem(KEY(uid)).then((v) => { if (!v) { setI(0); setOpen(true); } }).catch(() => null);
  }, [uid, inTabs]);

  useEffect(() => {
    const f = () => { setI(0); setOpen(true); };
    listeners.add(f);
    return () => { listeners.delete(f); };
  }, []);

  function close() {
    setOpen(false);
    if (uid) AsyncStorage.setItem(KEY(uid), new Date().toISOString()).catch(() => null);
  }

  if (!open || !uid) return null;
  // Fin de la visite : on ouvre directement le premier voyage (écran Créer), pour commencer tout de suite.
  function finish() { close(); router.push({ pathname: '/create', params: { premier: '1' } }); }
  return <Tour step={i} onNext={() => (i === STEPS.length - 1 ? finish() : setI(i + 1))} onBack={i > 0 ? () => setI(i - 1) : undefined} onSkip={close} />;
}

/** Affichage de la visite (exporté pour les aperçus). */
export function Tour({ step, onNext, onBack, onSkip }: { step: number; onNext: () => void; onBack?: () => void; onSkip: () => void }) {
  const insets = useSafeAreaInsets();
  const [size, setSize] = useState({ w: 390, h: 800 });
  const s = STEPS[step]!;
  const last = step === STEPS.length - 1;

  // Position de la cible à l'écran (barre d'onglets : marges de 12, hauteur 84, 10 du bas).
  const { w, h } = size;
  const bottomBar = h - insets.bottom - 10 - 42;
  const target = s.target === 'center' ? null
    : s.target === 'friends' ? { x: w - 12 - 20, y: insets.top + 30, r: 26 }
    : { x: 12 + ((w - 24) * (s.target.tab + 0.5)) / 5, y: bottomBar, r: s.target.tab === 2 ? 40 : 34 };
  const below = !!target && target.y < h / 2;
  const big = target ? TRIPY : TRIPY * 1.4;

  // Tripy : au-dessus d'un onglet, sous le bouton du haut, ou au centre.
  const tx = target ? Math.min(w - TRIPY - 8, Math.max(8, target.x - TRIPY / 2)) : (w - big) / 2;
  const ty = !target ? h * 0.2 : below ? target.y + target.r + 8 : target.y - target.r - TRIPY - 4;
  const pos = useRef(new Animated.ValueXY({ x: tx, y: ty })).current;
  const pop = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.spring(pos, { toValue: { x: tx, y: ty }, useNativeDriver: false, friction: 7 }).start();
    pop.setValue(0);
    Animated.timing(pop, { toValue: 1, duration: 260, easing: Easing.out(Easing.back(1.4)), useNativeDriver: false }).start();
  }, [tx, ty, step]);

  const bubbleTop = !target ? ty + big + 8 : below ? ty + TRIPY + 4 : undefined;
  const bubbleBottom = target && !below ? h - ty + 4 : undefined;

  return (
    <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      <Pressable style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(20,33,61,0.55)' }} onPress={onNext} accessibilityLabel="Continuer" />

      {target ? (
        <View pointerEvents="none" style={{ position: 'absolute', left: target.x - target.r, top: target.y - target.r, width: target.r * 2, height: target.r * 2, borderRadius: target.r,
          borderWidth: 3, borderColor: '#FFFFFF', backgroundColor: 'rgba(255,255,255,0.18)', boxShadow: '0 0 0 6px rgba(255,255,255,0.25), 0 0 24px rgba(255,255,255,0.6)' }} />
      ) : null}

      <Animated.View pointerEvents="none" style={{ position: 'absolute', left: pos.x, top: pos.y, transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }) }] }}>
        <Image source={MASCOT[s.pose]} style={{ width: big, height: big }} contentFit="contain" accessibilityLabel={MASCOT_NAME} />
      </Animated.View>

      <Animated.View style={{ position: 'absolute', left: 16, right: 16, top: bubbleTop, bottom: bubbleBottom, opacity: pop }}>
        <View style={{ backgroundColor: colors.card, borderRadius: radius.xl, padding: space.lg, boxShadow: '0 10px 30px rgba(0,0,0,0.25)' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
            <Text accessibilityRole="header" style={{ fontFamily: fonts.display, fontSize: 20, color: colors.ink, flex: 1 }}>{s.title}</Text>
            <Text style={{ fontFamily: fonts.medium, fontSize: 12, color: colors.muted }}>{step + 1}/{STEPS.length}</Text>
          </View>
          <Text style={{ fontFamily: fonts.body, fontSize: 16, lineHeight: 22, color: colors.ink }}>{s.text}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: space.md, gap: space.sm }}>
            {!last ? (
              <Pressable onPress={onSkip} accessibilityRole="button" hitSlop={10} style={{ paddingVertical: 8, paddingRight: 8 }}>
                <Text style={{ fontFamily: fonts.semibold, color: colors.muted, fontSize: 15 }}>Passer</Text>
              </Pressable>
            ) : null}
            <View style={{ flex: 1 }} />
            {onBack ? (
              <Pressable onPress={onBack} accessibilityRole="button" hitSlop={8} style={{ paddingVertical: 10, paddingHorizontal: 12 }}>
                <Text style={{ fontFamily: fonts.semibold, color: colors.ink, fontSize: 15 }}>Retour</Text>
              </Pressable>
            ) : null}
            <Pressable onPress={onNext} accessibilityRole="button"
              style={{ backgroundColor: colors.primary, borderRadius: 999, paddingVertical: 10, paddingHorizontal: 20 }}>
              <Text style={{ fontFamily: fonts.bold, color: '#FFFFFF', fontSize: 15 }}>{last ? 'Raconter mon voyage' : 'Suivant'}</Text>
            </Pressable>
          </View>
        </View>
      </Animated.View>
    </View>
  );
}
