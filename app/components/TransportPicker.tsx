import { Pressable, Text, View } from 'react-native';
import { Chip } from '@/components/ui';
import { colors, fonts, HIT, space, type } from '@/lib/theme';

export type Transport = 'plane' | 'car' | 'train' | 'bus' | 'boat' | 'walk';
export const TRANSPORTS: { value: Transport; label: string }[] = [
  { value: 'plane', label: '✈️ Avion' }, { value: 'car', label: '🚗 Voiture' }, { value: 'train', label: '🚆 Train' },
  { value: 'bus', label: '🚌 Bus' }, { value: 'boat', label: '⛴️ Bateau' }, { value: 'walk', label: '🚶 À pied' },
];
const tLabel = (v: Transport) => TRANSPORTS.find((t) => t.value === v)?.label ?? v;

// Plusieurs transports possibles entre deux étapes, dans l'ordre où on les touche (ex. avion puis bateau).
export function TransportPicker({ value, onChange, question }: { value: Transport[]; onChange: (v: Transport[]) => void; question: string }) {
  const toggle = (t: Transport) => onChange(value.includes(t) ? value.filter((x) => x !== t) : [...value, t]);
  return (
    <>
      <Text style={[type.small, { marginTop: space.sm }]}>{question}</Text>
      <Text style={[type.small, { fontSize: 12 }]}>Vous pouvez en choisir plusieurs, dans l’ordre du trajet.</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: space.xs }}>
        {TRANSPORTS.map((t) => {
          const n = value.indexOf(t.value);
          return <Chip key={t.value} label={n >= 0 && value.length > 1 ? `${n + 1}. ${t.label}` : t.label} selected={n >= 0} onPress={() => toggle(t.value)} />;
        })}
      </View>
      {value.length > 1 ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: space.xs }}>
          <Text style={{ fontFamily: fonts.semibold, fontSize: 14, color: colors.ink, flexShrink: 1 }}>{value.map(tLabel).join('  puis  ')}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Inverser l’ordre des transports" onPress={() => onChange([...value].reverse())}
            style={{ minHeight: HIT, justifyContent: 'center', paddingHorizontal: 4 }}>
            <Text style={{ fontFamily: fonts.semibold, fontSize: 14, color: colors.lagoonDark }}>⇄ Inverser</Text>
          </Pressable>
        </View>
      ) : null}
    </>
  );
}
