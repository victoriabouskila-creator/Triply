import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef } from 'react';
import { Pressable, Text } from 'react-native';
import { Field } from '@/components/ui';
import { useDictation } from '@/lib/dictation';
import { colors, fieldShadow, fonts, HIT, space, type } from '@/lib/theme';

// Grande zone pour raconter son voyage, à l'écrit ou à la voix.
export function StoryBox({ value, onChange, label = 'Votre récit', placeholder }: {
  value: string; onChange: (v: string) => void; label?: string; placeholder?: string;
}) {
  // La dictée ajoute à la fin du texte le plus récent (même si on a écrit entre-temps).
  const latest = useRef(value);
  latest.current = value;
  const d = useDictation(() => latest.current, (v) => { latest.current = v; onChange(v); });
  // On quitte l'écran (ou on passe à l'adresse suivante) : la dictée s'arrête.
  const stopRef = useRef(d.stop); stopRef.current = d.stop;
  useEffect(() => () => stopRef.current(), []);
  return (
    <>
      <Field label={label} value={value} onChangeText={onChange} multiline maxLength={8000} boxHeight={240}
        placeholder={placeholder ?? 'Ex. : Le premier soir on a dormi à l’hôtel Artemide, super bien placé. On a dîné chez Roscioli, incroyable mais un peu cher. Le lendemain matin, le Colisée : trop de monde…'}
        hint={d.available ? undefined : 'Astuce : touchez le micro 🎤 de votre clavier pour dicter au lieu d’écrire.'} />
      {d.available ? (
        <Pressable accessibilityRole="button" accessibilityLabel={d.listening ? 'Arrêter la dictée' : 'Dicter mon récit'} onPress={d.toggle}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', minHeight: HIT, paddingHorizontal: 16, borderRadius: 999, marginTop: -space.sm, marginBottom: space.md,
            backgroundColor: d.listening ? colors.primary : colors.card, ...(d.listening ? {} : fieldShadow) }}>
          <Ionicons name={d.listening ? 'stop' : 'mic'} size={18} color={d.listening ? '#FFFFFF' : colors.ink} />
          <Text style={{ fontFamily: fonts.semibold, fontSize: 15, color: d.listening ? '#FFFFFF' : colors.ink }}>{d.listening ? 'J’écoute… parlez, puis touchez pour arrêter' : 'Dicter'}</Text>
        </Pressable>
      ) : null}
      {d.denied ? (
        <Text style={[type.small, { color: colors.danger, marginTop: -space.sm, marginBottom: space.md }]}>
          Le micro est refusé, donc la dictée ne peut pas démarrer. Autorisez le micro dans les réglages du navigateur, puis réessayez.
        </Text>
      ) : null}
    </>
  );
}
