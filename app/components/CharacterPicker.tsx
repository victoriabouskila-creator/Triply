import { Image } from 'expo-image';
import { Pressable, Text, View } from 'react-native';
import { CHARACTERS, type CharacterKey, characterPath } from '@/lib/mascot';
import { colors, fieldShadow, fonts, space, type } from '@/lib/theme';

/** Grille des personnages FriendTrip à choisir comme photo de profil. */
export function CharacterPicker({ current, onPick, busy }: { current: string | null | undefined; onPick: (path: string) => void; busy?: boolean }) {
  return (
    <View>
      <Text style={[type.label, { marginBottom: space.sm }]}>Ou choisissez un personnage</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {(Object.keys(CHARACTERS) as CharacterKey[]).map((k) => {
          const c = CHARACTERS[k];
          const path = characterPath(k);
          const selected = current === path;
          return (
            <Pressable key={k} disabled={busy} onPress={() => onPick(path)} accessibilityRole="radio" accessibilityState={{ checked: selected }}
              accessibilityLabel={`Personnage ${c.label}`} style={{ alignItems: 'center', width: 70, opacity: busy && !selected ? 0.5 : 1 }}>
              <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
                borderWidth: 3, borderColor: selected ? colors.primary : 'transparent', ...(selected ? {} : fieldShadow) }}>
                <Image source={c.image} style={{ width: 58, height: 58, marginTop: 6 }} contentFit="contain" />
              </View>
              <Text style={{ fontFamily: selected ? fonts.bold : fonts.body, fontSize: 12, color: colors.ink, marginTop: 4 }} numberOfLines={1}>{c.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
