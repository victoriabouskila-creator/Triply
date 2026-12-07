import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { useCountries } from '@/components/CountryPicker';
import { DESTINATIONS } from '@/lib/destinations';
import { colors, fonts, HIT, radius, space, type } from '@/lib/theme';
import type { Country } from '@/lib/types';

// Champ « ville » avec suggestions : en tapant « lond », on choisit « Londres — Angleterre, Royaume-Uni ».
// La ville et son pays sont reliés d'office ; plus besoin de choisir le pays à part.
// Base : villes de 10 000 habitants et plus (GeoNames, CC BY 4.0), noms en français, embarquée dans l'appli (hors ligne).

type CityHit = { id: number; name: string; region: string; country: string; countryCode: string; population: number };
type Index = { search: (q: string, o?: { limit?: number }) => CityHit[] };
let index: Promise<Index> | null = null;
// Les grandes destinations touristiques passent devant les homonymes (Venise avant Vénissieux).
const strip = (x: string) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const FAMOUS = new Set(DESTINATIONS.map((d) => `${strip(d.name.split(' ')[0])}|${d.countryCode}`));
const famous = (h: CityHit) => FAMOUS.has(`${strip(h.name)}|${h.countryCode}`);
function loadIndex(): Promise<Index> {
  if (!index) {
    index = import('i18n-cities/10000').then(({ loadCities }) =>
      loadCities({ locale: 'fr', locales: { fr: () => import('i18n-cities/locales/fr') } }) as Promise<Index>);
    index.catch(() => { index = null; });
  }
  return index;
}

export function CityField({ label, value, country, onChange, onOtherCountry }: {
  label: string;
  value: string;
  country: Country | null;
  onChange: (v: { label: string; country: Country | null }) => void;
  /** Ville absente de la base : choisir le pays à la main. */
  onOtherCountry: () => void;
}) {
  const countries = useCountries();
  const [hits, setHits] = useState<CityHit[]>([]);
  const [focused, setFocused] = useState(false);
  const [ready, setReady] = useState(false);
  const typed = useRef(false);

  useEffect(() => { loadIndex().then(() => setReady(true)).catch(() => null); }, []);
  useEffect(() => {
    const q = value.trim();
    if (!typed.current || q.length < 2 || !ready) { setHits([]); return; }
    let alive = true;
    loadIndex().then((ix) => {
      if (!alive) return;
      const list = ix.search(q, { limit: 12 });
      const top = (h: CityHit) => famous(h) && strip(h.name).startsWith(strip(q.trim()));
      setHits([...list.filter(top), ...list.filter((h) => !top(h))].slice(0, 6));
    });
    return () => { alive = false; };
  }, [value, ready]);

  const countryOf = (code: string) => countries.find((c) => c.code === code) ?? null;
  const pick = (h: CityHit) => {
    typed.current = false;
    setHits([]);
    onChange({ label: h.name, country: countryOf(h.countryCode) ?? { code: h.countryCode, name_fr: h.country, continent: null } as unknown as Country });
  };

  return (
    <View style={{ marginBottom: space.md }}>
      <Text style={type.label}>{label}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 52, borderWidth: 1.5, borderColor: focused ? colors.ink : colors.line, borderRadius: radius.md, backgroundColor: colors.card, paddingHorizontal: space.md, marginTop: 6 }}>
        <Ionicons name="location-outline" size={20} color={colors.muted} />
        <TextInput
          accessibilityLabel={label}
          value={value}
          onChangeText={(v) => { typed.current = true; onChange({ label: v, country: null }); }}
          onFocus={() => setFocused(true)}
          onBlur={() => setTimeout(() => setFocused(false), 200)}
          placeholder="Tapez une ville : Rome, Lisbonne…"
          placeholderTextColor={colors.muted}
          autoCorrect={false}
          style={[{ flex: 1, minWidth: 0, fontFamily: fonts.body, fontSize: 16, color: colors.ink, paddingVertical: 12, paddingHorizontal: space.sm }, { outlineStyle: 'none' } as object]}
        />
        {country ? (
          <View style={{ flexShrink: 0, maxWidth: '45%', backgroundColor: colors.lagoonSoft, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}>
            <Text numberOfLines={1} style={{ fontFamily: fonts.semibold, fontSize: 13, color: colors.lagoonInk }}>{country.name_fr}</Text>
          </View>
        ) : null}
      </View>

      {hits.length ? (
        <View accessibilityRole="list" style={{ marginTop: 4, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, backgroundColor: colors.card, overflow: 'hidden' }}>
          {hits.map((h, i) => (
            <Pressable key={h.id} accessibilityRole="button" accessibilityLabel={`${h.name}, ${h.region ? `${h.region}, ` : ''}${h.country}`} onPress={() => pick(h)}
              style={({ pressed }) => ({ minHeight: HIT, paddingHorizontal: space.md, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: space.sm,
                backgroundColor: pressed ? colors.chip : colors.card, borderTopWidth: i ? 1 : 0, borderTopColor: colors.line })}>
              <Ionicons name="business-outline" size={18} color={colors.muted} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: fonts.semibold, fontSize: 15, color: colors.ink }}>{h.name}</Text>
                <Text style={[type.small, { fontSize: 13 }]} numberOfLines={1}>{[h.region, countryOf(h.countryCode)?.name_fr ?? h.country].filter(Boolean).join(', ')}</Text>
              </View>
            </Pressable>
          ))}
        </View>
      ) : null}

      {value.trim().length >= 2 && !country && !hits.length && typed.current && ready ? (
        <Pressable accessibilityRole="button" onPress={onOtherCountry} style={{ minHeight: HIT, justifyContent: 'center' }}>
          <Text style={{ fontFamily: fonts.semibold, fontSize: 14, color: colors.lagoonDark }}>Ville introuvable ? Choisir son pays</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
