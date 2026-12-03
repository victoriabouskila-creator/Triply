import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Scene } from '@/components/Scene';
import { Button, Card, Chip, Field } from '@/components/ui';
import { EXAMPLE_QUERIES, suggestDestinations, type Destination } from '@/lib/destinations';
import { colors, fonts, space, type } from '@/lib/theme';

// Conseil de destinations à partir de mots-clés (« en famille, musées en Europe »).
// Recherche locale dans le catalogue Triply : instantanée, gratuite, sans IA.
export function DestinationAdvisor({ onPick, pickLabel = 'Choisir cette destination', title = 'Pas d’idée ? Dites-nous ce qui vous fait envie' }: {
  onPick: (d: Destination) => void;
  pickLabel?: string;
  title?: string;
}) {
  const [q, setQ] = useState('');
  const { results, understood } = useMemo(() => suggestDestinations(q), [q]);
  const typed = q.trim().length >= 3;

  return (
    <Card>
      <Text style={[type.label, { marginBottom: space.sm }]}>{title}</Text>
      <Field label="Vos envies" value={q} onChangeText={setQ} placeholder="En famille, musées en Europe…" returnKeyType="search"
        hint="Qui part, ce que vous aimez, un continent, une saison, un budget." />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: space.sm }} contentContainerStyle={{ gap: 8 }}>
        {EXAMPLE_QUERIES.map((e) => <Chip key={e} label={e} selected={q === e} onPress={() => setQ(e)} />)}
      </ScrollView>

      {typed && !understood ? (
        <Text style={type.small}>Essayez avec des mots comme « famille », « plage », « musées », « Asie », « hiver » ou « petit budget ».</Text>
      ) : null}
      {typed && understood && !results.length ? (
        <Text style={type.small}>Aucune destination du catalogue ne correspond à tout cela. Retirez un critère pour voir plus d’idées.</Text>
      ) : null}

      {results.map(({ destination: d, reasons }) => (
        <View key={d.key} style={{ flexDirection: 'row', gap: space.md, paddingVertical: space.md, borderTopWidth: 1, borderTopColor: colors.line }}>
          <View style={{ width: 112 }}>
            <Scene scene={d.scene} height={84} ratio={4 / 3} radius={14} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: fonts.semibold, fontSize: 16, color: colors.ink }}>{d.name}</Text>
            <Text style={type.small}>{d.country} · {'€'.repeat(d.budget)}</Text>
            <Text style={[type.small, { marginTop: 2, color: colors.ink }]}>{d.pitch}</Text>
            {reasons.length ? <Text style={[type.small, { marginTop: 2, color: colors.primary }]}>{reasons.join(' · ')}</Text> : null}
            <Pressable accessibilityRole="button" accessibilityLabel={`${pickLabel} : ${d.name}`} onPress={() => onPick(d)} style={{ marginTop: 6, alignSelf: 'flex-start', paddingVertical: 6 }}>
              <Text style={{ fontFamily: fonts.bold, fontSize: 14, color: colors.primary }}>{pickLabel} ›</Text>
            </Pressable>
          </View>
        </View>
      ))}
      {results.length ? (
        <Text style={[type.small, { marginTop: space.xs }]}>Idées éditoriales Triply : budget sur place et saisons indicatifs, à vérifier avant de réserver.</Text>
      ) : null}
      {typed && results.length ? <Button label="Effacer" variant="ghost" small onPress={() => setQ('')} /> : null}
    </Card>
  );
}
