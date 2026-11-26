import Ionicons from '@expo/vector-icons/Ionicons';
import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { colors, HIT, space, type } from '@/lib/theme';

export function Steps({ current, total }: { current: number; total: number }) {
  return (
    <View style={{ flexDirection: 'row', gap: 4, paddingHorizontal: space.lg }} accessibilityLabel={`Étape ${current} sur ${total}`}>
      {Array.from({ length: total }, (_, i) => (
        <View key={i} style={{ flex: 1, height: 5, borderRadius: 3, backgroundColor: i < current ? colors.primary : '#E7DED2' }} />
      ))}
    </View>
  );
}

export function Check({ checked, onToggle, children }: { checked: boolean; onToggle: () => void; children: ReactNode }) {
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked }} onPress={onToggle}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: HIT, marginBottom: 4 }}>
      <View style={{ width: 24, height: 24, borderRadius: 7, borderWidth: 2, borderColor: checked ? colors.primary : '#9AA2B5', backgroundColor: checked ? colors.primary : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
        {checked ? <Ionicons name="checkmark" size={17} color="#FFFFFF" /> : null}
      </View>
      <Text style={[type.body, { flex: 1, fontSize: 14 }]}>{children}</Text>
    </Pressable>
  );
}

