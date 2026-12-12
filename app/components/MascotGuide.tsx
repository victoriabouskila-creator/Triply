import AsyncStorage from '@react-native-async-storage/async-storage';
import { Image } from 'expo-image';
import { useSegments } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { MASCOT, MASCOT_NAME, type MascotPose } from '@/lib/mascot';
import { colors, fonts, radius, shadow, space, type } from '@/lib/theme';

/*
 * Présentation de Triply par la mascotte : montrée une fois après l'inscription
 * (et pour les comptes existants à la mise à jour), puis à la demande depuis le profil.
 */
const KEY = (uid: string) => `triply:guide:v1:${uid}`;
const listeners = new Set<() => void>();
/** Rouvre la présentation (bouton « Revoir la présentation »). */
export function openMascotGuide() { listeners.forEach((f) => f()); }

export const SLIDES: { pose: MascotPose | 'trio'; title: string; text: string }[] = [
  { pose: 'salut', title: `Salut, moi c’est ${MASCOT_NAME} !`, text: 'Je t’accompagne dans Triply. Je te montre l’essentiel en 30 secondes.' },
  { pose: 'souvenir', title: 'Raconte tes voyages', text: 'Dis-moi simplement ce que tu as fait, à l’écrit ou à la voix : je range tout, jour par jour, avec tes photos.' },
  { pose: 'carte', title: 'Tes bonnes adresses', text: 'Hôtels, restos, activités : chaque adresse a ton avis, et tout apparaît sur la carte du voyage.' },
  { pose: 'trio', title: 'Partis à plusieurs ?', text: 'Indique avec qui tu es parti. Chacun reprend le voyage et donne son avis : plusieurs regards sur le même voyage.' },
  { pose: 'jumelles', title: 'Les adresses de tes amis', text: 'Découvre où sont allés tes proches et garde leurs meilleures adresses pour ton prochain voyage.' },
  { pose: 'saute', title: 'C’est parti !', text: 'Commence par raconter un voyage que tu as fait. Je reste dans le coin si tu as besoin.' },
];

export function MascotGuide() {
  const { session } = useAuth();
  const segments = useSegments();
  const uid = session?.user.id;
  const [open, setOpen] = useState(false);
  const [i, setI] = useState(0);
  const checked = useRef<string | null>(null);
  const top = segments[0] ?? '';
  const blocked = !uid || top === '(auth)' || top === 'onboarding' || top === 'reset-password';

  useEffect(() => {
    if (blocked || checked.current === uid) return;
    checked.current = uid!;
    AsyncStorage.getItem(KEY(uid!)).then((v) => { if (!v) { setI(0); setOpen(true); } }).catch(() => null);
  }, [blocked, uid]);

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
  const s = SLIDES[i]!;
  const last = i === SLIDES.length - 1;
  return (
    <Modal visible transparent animationType="fade" onRequestClose={close}>
      <GuideCard slide={s} index={i} count={SLIDES.length} last={last}
        onNext={() => (last ? close() : setI(i + 1))} onBack={i > 0 ? () => setI(i - 1) : undefined} onSkip={close} />
    </Modal>
  );
}

export function GuideCard({ slide, index, count, last, onNext, onBack, onSkip }: {
  slide: (typeof SLIDES)[number]; index: number; count: number; last: boolean; onNext: () => void; onBack?: () => void; onSkip: () => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: 'rgba(20,33,61,0.45)', justifyContent: 'flex-end', alignItems: 'center' }}>
      <View style={{ width: '100%', maxWidth: 480, backgroundColor: colors.bg, borderTopLeftRadius: 32, borderTopRightRadius: 32,
        paddingHorizontal: space.xl, paddingTop: space.lg, paddingBottom: insets.bottom + space.xl, ...shadow }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <View style={{ flexDirection: 'row', gap: 6 }} accessibilityLabel={`Étape ${index + 1} sur ${count}`}>
            {Array.from({ length: count }, (_, k) => (
              <View key={k} style={{ width: k === index ? 22 : 8, height: 8, borderRadius: 4, backgroundColor: k === index ? colors.primary : '#E2D9CC' }} />
            ))}
          </View>
          {!last ? (
            <Pressable onPress={onSkip} accessibilityRole="button" hitSlop={12}>
              <Text style={{ fontFamily: fonts.semibold, color: colors.muted, fontSize: 15 }}>Passer</Text>
            </Pressable>
          ) : null}
        </View>

        <View style={{ height: 230, alignItems: 'center', justifyContent: 'center', marginVertical: space.md, backgroundColor: '#FFF1D6', borderRadius: radius.xl }}>
          {slide.pose === 'trio' ? (
            <View style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
              <Image source={require('../assets/mascot/lagon.png')} style={{ width: 100, height: 100 }} contentFit="contain" />
              <Image source={require('../assets/mascot/miel.png')} style={{ width: 110, height: 110, marginHorizontal: -8 }} contentFit="contain" />
              <Image source={require('../assets/mascot/corail.png')} style={{ width: 120, height: 120 }} contentFit="contain" />
            </View>
          ) : (
            <Image source={MASCOT[slide.pose]} style={{ width: 200, height: 200 }} contentFit="contain" accessibilityLabel={MASCOT_NAME} />
          )}
        </View>

        <Text accessibilityRole="header" style={[type.title, { fontSize: 26, textAlign: 'center' }]}>{slide.title}</Text>
        <Text style={[type.body, { color: colors.muted, textAlign: 'center', marginTop: space.sm, marginBottom: space.lg, minHeight: 66 }]}>{slide.text}</Text>

        <Button label={last ? 'C’est parti' : 'Suivant'} onPress={onNext} />
        {onBack ? <Button label="Retour" variant="ghost" onPress={onBack} /> : <View style={{ height: 48 }} />}
      </View>
    </View>
  );
}
