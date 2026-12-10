import { Pressable, Text, View } from 'react-native';
import { savedWhen } from '@/lib/narrate';
import { colors, fonts, space, type } from '@/lib/theme';

// « Brouillon repris » : le récit en cours a été retrouvé sur l'appareil.
export function DraftBanner({ when, onReset }: { when: string; onReset: () => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: space.md }}>
      <Text style={[type.small, { flex: 1, color: colors.ink }]}>Brouillon repris ({savedWhen(when)}).</Text>
      <Pressable accessibilityRole="button" onPress={onReset} hitSlop={8} style={{ minHeight: 36, justifyContent: 'center' }}>
        <Text style={{ fontFamily: fonts.semibold, fontSize: 14, color: colors.lagoonDark }}>Tout recommencer</Text>
      </Pressable>
    </View>
  );
}
