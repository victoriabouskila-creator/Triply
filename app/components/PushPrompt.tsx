import AsyncStorage from '@react-native-async-storage/async-storage';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Button } from '@/components/ui';
import { enablePush, pushState, syncPush, type PushState } from '@/lib/push';
import { colors, fonts, radius, space, type, shadow } from '@/lib/theme';

const HIDE_KEY = 'friendtrip:push:masque';

/** Carte « Activer les notifications » sur l'Accueil (seulement si le téléphone peut en recevoir). */
export function PushPrompt() {
  const [state, setState] = useState<PushState>('unsupported');
  const [hidden, setHidden] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setState(pushState());
    syncPush();
    AsyncStorage.getItem(HIDE_KEY).then((v) => setHidden(!!v)).catch(() => setHidden(false));
  }, []);

  if (hidden || (state !== 'default' && state !== 'denied')) return null;
  const hide = () => { setHidden(true); AsyncStorage.setItem(HIDE_KEY, '1').catch(() => null); };

  return (
    <View style={{ backgroundColor: colors.card, borderRadius: radius.md, padding: space.md, marginBottom: space.md, ...shadow }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
        <Ionicons name="notifications" size={24} color={colors.coral} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: fonts.bold, fontSize: 16, color: colors.ink }}>Activer les notifications</Text>
          <Text style={[type.small, { marginTop: 2 }]}>Sachez tout de suite quand quelqu’un demande à vous suivre, vous écrit ou dit que vous étiez du voyage.</Text>
        </View>
        <Pressable onPress={hide} hitSlop={10} accessibilityRole="button" accessibilityLabel="Masquer">
          <Ionicons name="close" size={20} color={colors.muted} />
        </Pressable>
      </View>
      {error ? <Text style={[type.small, { color: colors.danger, marginTop: 6 }]}>{error}</Text> : null}
      <Button label="Activer" icon="notifications-outline" loading={busy} style={{ marginTop: space.sm }} onPress={async () => {
        setBusy(true); setError(null);
        try {
          const s = await enablePush();
          setState(s);
          if (s === 'denied') setError('Notifications refusées. Pour changer d’avis : Réglages → Notifications → FriendTrip.');
        } catch {
          setError('Impossible d’activer les notifications pour le moment. Réessayez plus tard.');
        } finally { setBusy(false); }
      }} />
    </View>
  );
}
