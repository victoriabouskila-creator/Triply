import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import { colors, fonts } from '@/lib/theme';
import { IconButton } from './ui';

/** En-tête des écrans secondaires : retour + titre (+ actions). */
export function BackHeader({ title, subtitle, right, fallback = '/', onBack }: { title?: string; subtitle?: string; right?: ReactNode; fallback?: string; onBack?: () => void }) {
  const router = useRouter();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingTop: 4, paddingBottom: 4 }}>
      <IconButton icon="chevron-back" label="Retour" onPress={onBack ?? (() => (router.canGoBack() ? router.back() : router.replace(fallback as never)))} />
      <View style={{ flex: 1 }}>
        {title ? <Text accessibilityRole="header" style={{ fontFamily: fonts.display, fontSize: 22, color: colors.ink }} numberOfLines={1}>{title}</Text> : null}
        {subtitle ? <Text style={{ fontFamily: fonts.body, fontSize: 12, color: colors.muted }}>{subtitle}</Text> : null}
      </View>
      {right}
    </View>
  );
}
