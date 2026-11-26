import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import {
  ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
  type TextInputProps, type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { t } from '@/lib/i18n';
import { avatarUrl } from '@/lib/photos';
import { colors, HIT, radius, space, type } from '@/lib/theme';
import type { Visibility } from '@/lib/types';

/** Écran défilant. Le padding bas évite que la barre d'onglets masque les boutons. */
export function Screen({ children, scroll = true, title }: { children: ReactNode; scroll?: boolean; title?: string }) {
  const body = (
    <>
      {title ? <Text style={[type.title, { marginBottom: space.lg }]} accessibilityRole="header">{title}</Text> : null}
      {children}
    </>
  );
  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      {scroll ? (
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">{body}</ScrollView>
      ) : (
        <View style={[styles.content, { flex: 1 }]}>{body}</View>
      )}
    </SafeAreaView>
  );
}

export function Button({
  label, onPress, variant = 'primary', loading, disabled, style, accessibilityHint,
}: {
  label: string; onPress: () => void; variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  loading?: boolean; disabled?: boolean; style?: ViewStyle; accessibilityHint?: string;
}) {
  const bg = { primary: colors.primary, secondary: colors.chip, danger: colors.card, ghost: 'transparent' }[variant];
  const fg = { primary: colors.primaryInk, secondary: colors.ink, danger: colors.danger, ghost: colors.primary }[variant];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: disabled || loading }}
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.btn,
        { backgroundColor: bg, opacity: disabled ? 0.5 : pressed ? 0.85 : 1 },
        variant === 'danger' && { borderWidth: 1, borderColor: colors.danger },
        style,
      ]}
    >
      {loading ? <ActivityIndicator color={fg} /> : <Text style={[styles.btnText, { color: fg }]}>{label}</Text>}
    </Pressable>
  );
}

export function Field({ label, hint, error, ...props }: TextInputProps & { label: string; hint?: string; error?: string | null }) {
  return (
    <View style={{ marginBottom: space.lg }}>
      <Text style={type.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.muted}
        style={[styles.input, props.multiline && { minHeight: 96, textAlignVertical: 'top' }, error ? { borderColor: colors.danger } : null]}
        {...props}
      />
      {error ? <Text style={[type.small, { color: colors.danger }]}>{error}</Text> : hint ? <Text style={type.small}>{hint}</Text> : null}
    </View>
  );
}

export function Avatar({ path, name, size = 44 }: { path: string | null | undefined; name: string; size?: number }) {
  const url = avatarUrl(path);
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || '?';
  const s = { width: size, height: size, borderRadius: size / 2 };
  if (url) {
    return <Image source={{ uri: url }} style={s} contentFit="cover" transition={150} accessibilityLabel={`Photo de ${name}`} />;
  }
  return (
    <View style={[s, styles.initials]} accessibilityLabel={`Avatar de ${name}`}>
      <Text style={{ color: colors.primaryInk, fontWeight: '700', fontSize: size * 0.38 }}>{initials}</Text>
    </View>
  );
}

export function EmptyState({ title, text, action }: { title: string; text: string; action?: ReactNode }) {
  return (
    <View style={styles.empty}>
      <Text style={type.h2}>{title}</Text>
      <Text style={[type.body, { color: colors.muted, textAlign: 'center', marginVertical: space.sm }]}>{text}</Text>
      {action}
    </View>
  );
}

export function Chip({ label, selected, onPress }: { label: string; selected?: boolean; onPress?: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      onPress={onPress}
      style={[styles.chip, selected && { backgroundColor: colors.primary }]}
    >
      <Text style={{ color: selected ? colors.primaryInk : colors.ink, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
}

export function VisibilityPicker({ value, onChange }: { value: Visibility; onChange: (v: Visibility) => void }) {
  return (
    <View style={{ marginBottom: space.lg }}>
      <Text style={type.label}>Qui peut voir ce voyage ?</Text>
      <View style={styles.row}>
        {(['private', 'friends', 'public'] as Visibility[]).map((v) => (
          <Chip key={v} label={t.visibility[v]} selected={value === v} onPress={() => onChange(v)} />
        ))}
      </View>
      <Text style={type.small}>{t.visibilityHint[value]}</Text>
    </View>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function ErrorText({ children }: { children: ReactNode }) {
  if (!children) return null;
  return <Text accessibilityLiveRegion="polite" style={[type.small, { color: colors.danger, marginBottom: space.md }]}>{children}</Text>;
}

export const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  content: { padding: space.lg, paddingBottom: 120 },
  btn: { minHeight: HIT + 4, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.xl, marginVertical: space.xs },
  btnText: { fontSize: 16, fontWeight: '700' },
  input: { minHeight: HIT + 4, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, backgroundColor: colors.card, paddingHorizontal: space.md, paddingVertical: space.sm, fontSize: 16, color: colors.ink, marginTop: space.xs },
  initials: { backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  empty: { alignItems: 'center', padding: space.xl, marginTop: space.xl },
  chip: { minHeight: 38, paddingHorizontal: space.lg, borderRadius: radius.pill, backgroundColor: colors.chip, justifyContent: 'center', marginRight: space.sm, marginBottom: space.sm },
  row: { flexDirection: 'row', flexWrap: 'wrap', marginTop: space.sm },
  card: { backgroundColor: colors.card, borderRadius: radius.lg, padding: space.lg, marginBottom: space.md, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
});
