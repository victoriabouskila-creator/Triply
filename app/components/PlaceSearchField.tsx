import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';
import { newSearchSession, pickPlace, suggestPlaces, type PlaceSuggestion } from '@/lib/google';
import { colors, fieldShadow, fieldShadowFocus, fonts, HIT, radius, space, type } from '@/lib/theme';

// Champ « Nom du lieu » qui propose les lieux Google pendant la frappe, en priorité autour de la ville du jour.
export function PlaceSearchField({ label, value, onChangeText, near, cc, placeholder, hint, onPicked, autoSearch }: {
  label: string; value: string; onChangeText: (v: string) => void;
  near: { lat: number; lng: number } | null; cc: string | null; placeholder?: string; hint?: string;
  onPicked: (r: { name: string; placeId: string | null; address: string | null; types: string[] }) => void;
  /** Lance la recherche tout de suite avec le texte déjà présent. */
  autoSearch?: boolean;
}) {
  const [focused, setFocused] = useState(false);
  const [hits, setHits] = useState<PlaceSuggestion[]>([]);
  const [busy, setBusy] = useState(false);
  const session = useRef(newSearchSession());
  const typed = useRef(!!autoSearch);

  useEffect(() => {
    const q = value.trim();
    if (!typed.current || q.length < 3) { setHits([]); return; }
    let alive = true;
    const t = setTimeout(async () => {
      setBusy(true);
      const list = await suggestPlaces(q, session.current, near, cc);
      if (alive) { setHits(list ?? []); setBusy(false); }
    }, 350);
    return () => { alive = false; clearTimeout(t); };
  }, [value, near?.lat, near?.lng, cc]);

  async function choose(s: PlaceSuggestion) {
    typed.current = false;
    setHits([]);
    onChangeText(s.name);
    setBusy(true);
    const r = await pickPlace(s, session.current, cc);
    setBusy(false);
    session.current = newSearchSession();
    onPicked({ name: s.name, placeId: r?.place_id ?? null, address: r?.address ?? s.detail ?? null, types: r?.types ?? s.types });
  }

  return (
    <View style={{ marginBottom: space.md }}>
      <Text style={type.label}>{label}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 52, borderRadius: radius.lg, backgroundColor: colors.card, paddingHorizontal: space.md, marginTop: 6, ...(focused ? fieldShadowFocus : fieldShadow) }}>
        <Ionicons name="search" size={19} color={colors.muted} />
        <TextInput
          accessibilityLabel={label}
          value={value}
          onChangeText={(v) => { typed.current = true; onChangeText(v); }}
          onFocus={() => setFocused(true)}
          onBlur={() => setTimeout(() => setFocused(false), 200)}
          placeholder={placeholder}
          placeholderTextColor={colors.muted}
          autoCorrect={false}
          style={[{ flex: 1, minWidth: 0, fontFamily: fonts.body, fontSize: 16, color: colors.ink, paddingVertical: 12, paddingHorizontal: space.sm }, { outlineStyle: 'none' } as object]}
        />
        {busy ? <ActivityIndicator size="small" color={colors.muted} /> : null}
      </View>
      {hits.length ? (
        <View accessibilityRole="list" style={{ marginTop: 8, borderRadius: radius.lg, backgroundColor: colors.card, paddingVertical: 4, ...fieldShadowFocus }}>
          {hits.map((h) => (
            <Pressable key={h.id} accessibilityRole="button" accessibilityLabel={`${h.name}, ${h.detail}`} onPress={() => choose(h)}
              style={({ pressed }) => ({ minHeight: HIT, paddingHorizontal: space.md, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: space.sm,
                backgroundColor: pressed ? colors.chip : colors.card, borderRadius: radius.md, marginHorizontal: 4 })}>
              <Ionicons name="location-outline" size={18} color={colors.muted} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: fonts.semibold, fontSize: 15, color: colors.ink }} numberOfLines={1}>{h.name}</Text>
                <Text style={[type.small, { fontSize: 13 }]} numberOfLines={1}>{h.detail}</Text>
              </View>
              {h.km != null ? <Text style={[type.small, { fontSize: 12 }]}>{h.km < 1 ? `${Math.round(h.km * 1000)} m` : `${h.km.toFixed(h.km < 10 ? 1 : 0)} km`}</Text> : null}
            </Pressable>
          ))}
          <Text style={[type.small, { fontSize: 11, textAlign: 'right', paddingHorizontal: space.md, paddingVertical: 4 }]}>Résultats Google</Text>
        </View>
      ) : hint ? <Text style={[type.small, { marginTop: 4 }]}>{hint}</Text> : null}
    </View>
  );
}
