import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { createElement, useState, type ComponentProps, type ReactNode } from 'react';
import {
  ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
  type TextInputProps, type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { t } from '@/lib/i18n';
import { avatarUrl } from '@/lib/photos';
import { MASCOT, type MascotPose, characterOf } from '@/lib/mascot';
import { colors, fonts, HIT, radius, shadow, space, type, fieldShadow, fieldShadowFocus, shadowLift } from '@/lib/theme';
import type { Visibility } from '@/lib/types';

export type IconName = ComponentProps<typeof Ionicons>['name'];

/** Écran défilant. Le padding bas évite que la barre d'onglets masque les boutons. */
export function Screen({ children, scroll = true, title, header, bottomPad = 120 }: {
  children: ReactNode; scroll?: boolean; title?: string; header?: ReactNode; bottomPad?: number;
}) {
  const body = (
    <>
      {title ? <Text style={[type.title, { marginBottom: space.lg }]} accessibilityRole="header">{title}</Text> : null}
      {children}
    </>
  );
  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      {header}
      {scroll ? (
        <ScrollView contentContainerStyle={[styles.content, { paddingBottom: bottomPad }]} keyboardShouldPersistTaps="handled">{body}</ScrollView>
      ) : (
        <View style={[styles.content, { flex: 1 }]}>{body}</View>
      )}
    </SafeAreaView>
  );
}

export function Button({
  label, onPress, variant = 'primary', loading, disabled, style, icon, accessibilityHint, small,
}: {
  label: string; onPress: () => void; variant?: 'primary' | 'secondary' | 'outline' | 'outlineLight' | 'follow' | 'danger' | 'ghost' | 'dark';
  loading?: boolean; disabled?: boolean; style?: ViewStyle; icon?: IconName; accessibilityHint?: string; small?: boolean;
}) {
  const v = {
    primary: { bg: colors.primary, fg: colors.primaryInk, border: colors.primary },
    dark: { bg: colors.ink, fg: '#FFFFFF', border: colors.ink },
    secondary: { bg: colors.chip, fg: colors.ink, border: colors.chip },
    outline: { bg: colors.card, fg: colors.ink, border: 'transparent', lift: true },
    outlineLight: { bg: 'transparent', fg: '#FFFFFF', border: 'rgba(255,255,255,0.75)' },
    follow: { bg: colors.card, fg: colors.lagoonDark, border: 'transparent', lift: true },
    danger: { bg: colors.card, fg: colors.danger, border: 'transparent', lift: true },
    ghost: { bg: 'transparent', fg: colors.lagoonDark, border: 'transparent' },
  }[variant] as { bg: string; fg: string; border: string; lift?: boolean };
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
        small && { minHeight: 38, paddingHorizontal: 14 },
        v.lift ? fieldShadow : null,
        { backgroundColor: v.bg, borderColor: v.border, opacity: disabled ? 0.5 : pressed ? 0.85 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] },
        style,
      ]}
    >
      {loading ? <ActivityIndicator color={v.fg} /> : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {icon ? <Ionicons name={icon} size={small ? 16 : 18} color={v.fg} /> : null}
          <Text style={[styles.btnText, { color: v.fg }, small && { fontSize: 13 }]}>{label}</Text>
        </View>
      )}
    </Pressable>
  );
}

export function IconButton({ icon, label, onPress, color = colors.ink, badge, size = 23, bg }: {
  icon: IconName; label: string; onPress: () => void; color?: string; badge?: number; size?: number; bg?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={badge ? `${label}, ${badge} nouveau${badge > 1 ? 'x' : ''}` : label}
      onPress={onPress}
      style={({ pressed }) => ({ width: HIT, height: HIT, borderRadius: HIT / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: bg, ...(bg ? fieldShadow : {}), opacity: pressed ? 0.6 : 1 })}
    >
      <Ionicons name={icon} size={size} color={color} />
      {badge ? (
        <View style={{ position: 'absolute', top: 6, right: 4, minWidth: 18, height: 18, paddingHorizontal: 4, borderRadius: 9, backgroundColor: colors.primary, borderWidth: 2, borderColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: '#FFFFFF', fontSize: 10, fontFamily: fonts.bold }}>{badge > 9 ? '9+' : badge}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

export function Field({ label, hint, error, right, secureTextEntry, boxHeight, ...props }: TextInputProps & { label: string; hint?: string; error?: string | null; right?: ReactNode; boxHeight?: number }) {
  const [shown, setShown] = useState(false);
  const [focused, setFocused] = useState(false);
  // Sur le web (iPhone compris), un vrai bouton HTML : l'appui de React Native ratait les touchers rapides
  // et le mot de passe ne s'affichait pas. On garde aussi le curseur dans le champ.
  const toggle = () => setShown((v) => !v);
  const eyeLabel = shown ? 'Masquer le mot de passe' : 'Afficher le mot de passe';
  const eyeIcon = <Ionicons name={shown ? 'eye-off-outline' : 'eye-outline'} size={22} color={colors.muted} />;
  const eye = !secureTextEntry ? null : Platform.OS === 'web' ? (
    createElement('button', {
      type: 'button', 'aria-label': eyeLabel, onClick: toggle,
      onMouseDown: (e: { preventDefault: () => void }) => e.preventDefault(),
      style: { width: HIT, height: HIT, marginRight: -8, display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: 'none', border: 'none', padding: 0, cursor: 'pointer', touchAction: 'manipulation', flexShrink: 0 },
    }, eyeIcon)
  ) : (
    <Pressable accessibilityRole="button" accessibilityLabel={eyeLabel} onPress={toggle} hitSlop={8}
      style={{ width: HIT, height: HIT, alignItems: 'center', justifyContent: 'center', marginRight: -8 }}>
      {eyeIcon}
    </Pressable>
  );
  return (
    <View style={{ marginBottom: space.md }}>
      <Text style={type.label}>{label}</Text>
      <View style={[styles.input, focused && fieldShadowFocus, props.multiline && { minHeight: boxHeight ?? 84, alignItems: 'flex-start' }, error ? { borderWidth: 1.5, borderColor: colors.danger } : null]}>
        <TextInput
          accessibilityLabel={label}
          placeholderTextColor={colors.muted}
          style={[{ flex: 1, fontFamily: fonts.body, fontSize: 16, color: colors.ink, paddingVertical: 10 }, { outlineStyle: 'none' } as object, props.multiline && { textAlignVertical: 'top', alignSelf: 'stretch' }, boxHeight ? { minHeight: boxHeight - 8 } : null]}
          {...props}
          onFocus={(e) => { setFocused(true); props.onFocus?.(e); }}
          onBlur={(e) => { setFocused(false); props.onBlur?.(e); }}
          secureTextEntry={secureTextEntry && !shown}
        />
        {right}{eye}
      </View>
      {error ? <Text style={[type.small, { color: colors.danger, marginTop: 4 }]}>{error}</Text> : hint ? <Text style={[type.small, { marginTop: 4 }]}>{hint}</Text> : null}
    </View>
  );
}

// Sans photo : une couleur par personne (toujours la même), aux tons de FriendTrip, avec les initiales en blanc.
const AVATAR_BG = ['#F26B4F', '#14A3A0', '#E39A2D', '#7B6CD9', '#3E8FE0', '#D9577F', '#3FA36B', '#C0663A'];
export function Avatar({ path, name, size = 44, ring }: { path: string | null | undefined; name: string; size?: number; ring?: string }) {
  const url = avatarUrl(path);
  const perso = characterOf(path);
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || '?';
  const bg = AVATAR_BG[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % AVATAR_BG.length];
  const fg = '#FFFFFF';
  const s = { width: size, height: size, borderRadius: size / 2 };
  const inner = perso ? (
    <View style={[s, { backgroundColor: perso.bg, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }]} accessibilityLabel={`Avatar de ${name}`}>
      <Image source={perso.image} style={{ width: size * 0.92, height: size * 0.92, marginTop: size * 0.1 }} contentFit="contain" />
    </View>
  ) : url ? (
    <Image source={{ uri: url }} style={s} contentFit="cover" transition={150} accessibilityLabel={`Photo de ${name}`} />
  ) : (
    <View style={[s, { backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }]} accessibilityLabel={`Avatar de ${name}`}>
      <Text style={{ color: fg, fontFamily: fonts.bold, fontSize: size * 0.36 }}>{initials}</Text>
    </View>
  );
  if (!ring) return inner;
  return <View style={{ padding: 3, borderRadius: size, borderWidth: 3, borderColor: ring }}>{inner}</View>;
}

/** Badge vert « créateur certifié » (attribué uniquement par FriendTrip). */
export function Certified({ size = 18, withLabel }: { size?: number; withLabel?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }} accessible accessibilityLabel="Créateur certifié">
      <Svg width={size} height={size} viewBox="0 0 24 24">
        <Path d="M12 1.5l2.6 1.9 3.2-.2 1 3 2.7 1.8-1 3.1 1 3.1-2.7 1.8-1 3-3.2-.2L12 22.5l-2.6-1.9-3.2.2-1-3-2.7-1.8 1-3.1-1-3.1 2.7-1.8 1-3 3.2.2z" fill={colors.certified} />
        <Path d="M7.8 12.3l2.8 2.8 5.6-5.8" fill="none" stroke="#FFFFFF" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
      </Svg>
      {withLabel ? <Text style={{ color: colors.certifiedInk, fontFamily: fonts.bold, fontSize: 13 }}>Certifié</Text> : null}
    </View>
  );
}

// La mascotte accompagne les écrans vides : la pose dépend du contexte (icône d'origine).
function poseFor(icon?: IconName): MascotPose {
  const n = String(icon ?? '');
  if (/lock|person-outline|search/.test(n)) return 'jumelles';
  if (/people/.test(n)) return 'marche';
  if (/book|create/.test(n)) return 'souvenir';
  if (/heart/.test(n)) return 'montre';
  if (/chat|mail/.test(n)) return 'salut';
  if (/camera|image/.test(n)) return 'photo';
  return 'carte';
}

export function EmptyState({ title, text, action, icon, mascot }: { title: string; text: string; action?: ReactNode; icon?: IconName; mascot?: MascotPose | false }) {
  const pose = mascot === false ? null : (mascot ?? poseFor(icon));
  return (
    <View style={styles.empty}>
      {pose ? <Image source={MASCOT[pose]} style={{ width: 132, height: 132, marginBottom: space.sm }} contentFit="contain" accessibilityIgnoresInvertColors />
        : icon ? <View style={{ width: 64, height: 64, borderRadius: 22, backgroundColor: colors.coralSoft, alignItems: 'center', justifyContent: 'center', marginBottom: space.md }}><Ionicons name={icon} size={30} color={colors.primary} /></View> : null}
      <Text style={[type.h2, { textAlign: 'center' }]}>{title}</Text>
      <Text style={[type.body, { color: colors.muted, textAlign: 'center', marginVertical: space.sm }]}>{text}</Text>
      {action}
    </View>
  );
}

export function Chip({ label, selected, onPress, tone }: { label: string; selected?: boolean; onPress?: () => void; tone?: 'coral' }) {
  const sel = tone === 'coral' ? { bg: colors.coralSoft, fg: colors.coralInk } : { bg: colors.ink, fg: '#FFFFFF' };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      onPress={onPress}
      style={[styles.chip, selected ? { backgroundColor: sel.bg } : fieldShadow]}
    >
      <Text style={{ color: selected ? sel.fg : colors.ink, fontFamily: fonts.semibold, fontSize: 14 }}>{label}</Text>
    </Pressable>
  );
}

export function Segmented<T extends string>({ options, value, onChange, label }: {
  options: { value: T; label: string }[]; value: T; onChange: (v: T) => void; label: string;
}) {
  return (
    <View accessibilityRole="tablist" accessibilityLabel={label} style={{ flexDirection: 'row', backgroundColor: colors.chip, borderRadius: 14, padding: 4 }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={o.value} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => onChange(o.value)}
            style={[{ flex: 1, minHeight: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center' }, on && { backgroundColor: colors.card, ...fieldShadow }]}>
            <Text style={{ fontFamily: on ? fonts.bold : fonts.semibold, fontSize: 14, color: on ? colors.ink : colors.muted }} numberOfLines={1}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const VISIBILITY_ICON: Record<Visibility, IconName> = { private: 'lock-closed-outline', friends: 'people-outline', public: 'globe-outline' };
const VISIBILITY_TITLE: Record<Visibility, string> = { private: 'Privé', friends: 'Amis seulement', public: 'Public' };

export function VisibilityPicker({ value, onChange }: { value: Visibility; onChange: (v: Visibility) => void }) {
  return (
    <View style={{ marginBottom: space.lg }} accessibilityRole="radiogroup">
      <Text style={[type.label, { marginBottom: space.sm }]}>Qui peut voir ce voyage ?</Text>
      {(['private', 'friends', 'public'] as Visibility[]).map((v) => {
        const on = v === value;
        return (
          <Pressable
            key={v}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            accessibilityLabel={`${VISIBILITY_TITLE[v]}. ${t.visibilityHint[v]}`}
            onPress={() => onChange(v)}
            style={{
              flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, marginBottom: 10, borderRadius: radius.lg,
              backgroundColor: colors.card, ...(on ? shadowLift : fieldShadow),
            }}
          >
            <Ionicons name={VISIBILITY_ICON[v]} size={22} color={on ? colors.ink : colors.muted} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: fonts.bold, fontSize: 15, color: colors.ink }}>{VISIBILITY_TITLE[v]}</Text>
              <Text style={[type.small, { marginTop: 2 }]}>{t.visibilityHint[v]}</Text>
            </View>
            <Ionicons name={on ? 'checkmark-circle' : 'ellipse-outline'} size={24} color={on ? colors.ink : '#B8B2A8'} />
          </Pressable>
        );
      })}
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

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: space.lg, marginBottom: space.sm }}>
      <Text style={type.h2} accessibilityRole="header">{children}</Text>
      {action}
    </View>
  );
}

export const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  content: { padding: space.lg },
  btn: { minHeight: 50, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.xl, marginVertical: space.xs, borderWidth: 1.5 },
  btnText: { fontSize: 16, fontFamily: fonts.bold },
  input: { minHeight: 50, borderRadius: radius.lg, backgroundColor: colors.card, paddingHorizontal: space.md, marginTop: 6, flexDirection: 'row', alignItems: 'center', ...fieldShadow },
  empty: { alignItems: 'center', padding: space.xl, marginTop: space.lg },
  chip: { minHeight: 38, paddingHorizontal: 16, borderRadius: radius.pill, backgroundColor: colors.card, justifyContent: 'center', marginRight: space.sm, marginBottom: space.sm },
  row: { flexDirection: 'row', flexWrap: 'wrap', marginTop: space.sm },
  card: { backgroundColor: colors.card, borderRadius: radius.lg, padding: space.lg, marginBottom: space.md, ...shadow },
});

// Note de 1 à 5 étoiles. Sans onChange : affichage seul.
export function Stars({ value, onChange, size = 28, label = 'Note' }: { value: number | null | undefined; onChange?: (v: number) => void; size?: number; label?: string }) {
  const v = value ?? 0;
  if (!onChange) {
    return (
      <View accessible accessibilityLabel={`${label} : ${v} sur 5`} style={{ flexDirection: 'row', gap: 2 }}>
        {[1, 2, 3, 4, 5].map((i) => <Ionicons key={i} name={i <= v ? 'star' : 'star-outline'} size={size} color={colors.sun} />)}
      </View>
    );
  }
  return (
    <View accessibilityRole="adjustable" accessibilityLabel={label} accessibilityValue={{ min: 0, max: 5, now: v, text: v ? `${v} sur 5` : 'pas de note' }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => onChange(Math.max(1, Math.min(5, v + (e.nativeEvent.actionName === 'increment' ? 1 : -1))))}
      style={{ flexDirection: 'row', gap: 2 }}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Pressable key={i} onPress={() => onChange(i)} hitSlop={4} accessibilityLabel={`${i} étoile${i > 1 ? 's' : ''}`}
          style={{ minWidth: HIT, minHeight: HIT, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name={i <= v ? 'star' : 'star-outline'} size={size} color={i <= v ? colors.sun : colors.muted} />
        </Pressable>
      ))}
    </View>
  );
}
