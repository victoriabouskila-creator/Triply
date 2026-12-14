import AsyncStorage from '@react-native-async-storage/async-storage';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { Button } from '@/components/ui';
import { enablePush, pushState, syncPush, type PushState } from '@/lib/push';
import { colors, fonts, radius, space, type, shadow } from '@/lib/theme';

/**
 * Fenêtre « Activer les notifications », affichée à chaque ouverture de l'appli tant que
 * les notifications ne sont pas activées. « Plus tard » la ferme pour cette session seulement.
 * (Le navigateur/iPhone exige un tap pour demander l'autorisation : on ne peut pas la lancer seule.)
 */
export function PushPrompt() {
  const [state, setState] = useState<PushState>('unsupported');
  const [dismissed, setDismissed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Ne pas recouvrir la vidéo d'intro du premier lancement : on attend qu'elle soit vue.
  const [introSeen, setIntroSeen] = useState(false);
  useEffect(() => {
    setState(pushState());
    syncPush();
    let timer: ReturnType<typeof setInterval> | undefined;
    const check = () => AsyncStorage.getItem('friendtrip:intro:vu').then((v) => { if (v) { setIntroSeen(true); if (timer) clearInterval(timer); } }).catch(() => setIntroSeen(true));
    check();
    timer = setInterval(check, 1000);
    return () => { if (timer) clearInterval(timer); };
  }, []);

  // Fenêtre ouverte si l'état est « pas encore décidé », ou pour montrer un refus juste après l'avoir reçu.
  const open = !dismissed && introSeen && (state === 'default' || (state === 'denied' && !!error));
  if (!open) return null;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => setDismissed(true)}>
      <View style={{ flex: 1, backgroundColor: 'rgba(20,33,61,0.45)', alignItems: 'center', justifyContent: 'center', padding: space.lg }}>
        <View accessibilityViewIsModal style={{ backgroundColor: colors.card, borderRadius: radius.lg, padding: space.lg, width: '100%', maxWidth: 380, ...shadow }}>
          <View style={{ alignItems: 'center' }}>
            <Ionicons name="notifications" size={44} color={colors.coral} />
          </View>
          <Text accessibilityRole="header" style={{ fontFamily: fonts.bold, fontSize: 20, color: colors.ink, textAlign: 'center', marginTop: space.sm }}>
            Ne manquez rien
          </Text>
          <Text style={[type.small, { textAlign: 'center', marginTop: space.xs }]}>
            Soyez prévenu quand quelqu’un vous écrit, demande à vous suivre, vous invite à voyager ou partage une nouvelle adresse.
          </Text>
          {error ? <Text style={[type.small, { color: colors.danger, marginTop: space.sm, textAlign: 'center' }]}>{error}</Text> : null}
          <Button label="Activer les notifications" icon="notifications-outline" loading={busy} style={{ marginTop: space.md }} onPress={async () => {
            setBusy(true); setError(null);
            try {
              const s = await enablePush();
              setState(s);
              if (s === 'denied') setError('Notifications refusées. Pour changer d’avis : Réglages → Notifications → FriendTrip.');
            } catch {
              setError('Impossible d’activer les notifications pour le moment. Réessayez plus tard.');
            } finally { setBusy(false); }
          }} />
          <Pressable onPress={() => setDismissed(true)} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center', marginTop: space.xs }}>
            <Text style={{ fontFamily: fonts.semibold, fontSize: 15, color: colors.muted, textAlign: 'center' }}>Plus tard</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}
