import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { colors, fonts, HIT, radius, shadow, space, type, fieldShadow, fieldShadowFocus } from '@/lib/theme';

const WEEK = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const pad = (n: number) => String(n).padStart(2, '0');
const toIso = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;

function formatLong(value: string): string {
  const d = new Date(value + 'T12:00:00');
  return d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' });
}

// Champ de date avec calendrier intégré : on change le mois et l'année, on touche le jour.
export function CalendarField({ label, value, onChange, minDate, placeholder = 'Choisir une date' }: {
  label: string; value: string; onChange: (v: string) => void; minDate?: string; placeholder?: string;
}) {
  const base = value ? new Date(value + 'T12:00:00') : minDate ? new Date(minDate + 'T12:00:00') : new Date();
  const [open, setOpen] = useState(false);
  const [year, setYear] = useState(base.getFullYear());
  const [month, setMonth] = useState(base.getMonth());

  const shift = (months: number) => {
    const d = new Date(year, month + months, 1);
    setYear(d.getFullYear());
    setMonth(d.getMonth());
  };

  // Semaine qui commence le lundi
  const offset = (new Date(year, month, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: (number | null)[] = [
    ...Array.from({ length: offset }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  const navBtn = (icon: 'chevron-back' | 'chevron-forward', label: string, onPress: () => void) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
      style={{ width: HIT, height: HIT, alignItems: 'center', justifyContent: 'center', borderRadius: HIT / 2, backgroundColor: colors.chip }}>
      <Ionicons name={icon} size={18} color={colors.ink} />
    </Pressable>
  );

  return (
    <View style={{ marginBottom: space.md }}>
      <Text style={[type.label, { marginBottom: 6 }]}>{label}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={`${label} : ${value ? formatLong(value) : 'non choisie'}`}
        onPress={() => setOpen(!open)}
        style={{ minHeight: 50, borderRadius: radius.lg, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.card, ...(open ? fieldShadowFocus : fieldShadow) }}>
        <Ionicons name="calendar-outline" size={18} color={colors.coralInk} />
        <Text style={{ fontFamily: fonts.semibold, fontSize: 16, color: value ? colors.ink : colors.muted, flex: 1 }}>
          {value ? formatLong(value) : placeholder}
        </Text>
      </Pressable>

      {open ? (
        <View style={{ marginTop: space.sm, backgroundColor: colors.card, borderRadius: radius.xl, padding: space.md, ...shadow }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space.sm }}>
            {navBtn('chevron-back', 'Année précédente', () => setYear(year - 1))}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              {navBtn('chevron-back', 'Mois précédent', () => shift(-1))}
              <Text accessibilityLiveRegion="polite" style={{ fontFamily: fonts.bold, fontSize: 16, color: colors.ink, minWidth: 130, textAlign: 'center', textTransform: 'capitalize' }}>
                {MONTHS[month]} {year}
              </Text>
              {navBtn('chevron-forward', 'Mois suivant', () => shift(1))}
            </View>
            {navBtn('chevron-forward', 'Année suivante', () => setYear(year + 1))}
          </View>

          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {WEEK.map((w, i) => (
              <Text key={i} style={{ width: '14.28%', textAlign: 'center', fontFamily: fonts.bold, fontSize: 12, color: colors.muted, paddingVertical: 4 }}>{w}</Text>
            ))}
            {cells.map((d, i) => {
              if (d === null) return <View key={`e${i}`} style={{ width: '14.28%', height: 40 }} />;
              const iv = toIso(year, month, d);
              const selected = iv === value;
              const disabled = !!minDate && iv < minDate;
              return (
                <Pressable key={iv} disabled={disabled} accessibilityRole="button" accessibilityLabel={formatLong(iv)}
                  accessibilityState={{ selected, disabled }}
                  onPress={() => { onChange(iv); setOpen(false); }}
                  style={{ width: '14.28%', height: 40, alignItems: 'center', justifyContent: 'center' }}>
                  <View style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: selected ? colors.coralInk : 'transparent' }}>
                    <Text style={{ fontFamily: selected ? fonts.bold : fonts.medium, fontSize: 15, color: selected ? '#FFFFFF' : disabled ? colors.line ?? '#C9B8B0' : colors.ink }}>{d}</Text>
                  </View>
                </Pressable>
              );
            })}
          </View>

          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: space.sm }}>
            <Pressable accessibilityRole="button" onPress={() => { onChange(''); setOpen(false); }} style={{ minHeight: HIT, justifyContent: 'center' }}>
              <Text style={{ fontFamily: fonts.semibold, color: colors.muted }}>Effacer</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => setOpen(false)} style={{ minHeight: HIT, justifyContent: 'center' }}>
              <Text style={{ fontFamily: fonts.bold, color: colors.coralInk }}>Fermer</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
    </View>
  );
}
