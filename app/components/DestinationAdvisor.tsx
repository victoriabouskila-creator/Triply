import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Scene } from '@/components/Scene';
import { Button, Card, Chip, Field } from '@/components/ui';
import { EXAMPLE_QUERIES, suggestDestinations, type Destination } from '@/lib/destinations';
import { colors, fonts, space, type } from '@/lib/theme';

// Conseil de destinations à partir de mots-clés (« en famille, musées en Europe »).
// Recherche locale dans le catalogue Triply : instantanée, gratuite, sans IA.
export function DestinationAdvisor({ onPick, pickLabel = 'Choisir cette destination', title = 'Pas d’idée ? Dites-nous ce qui vous fait envie' }: {
  onPick: (d: Destination) => void | Promise<void>;
  pickLabel?: string;
  title?: string;
}) {
  const [q, setQ] = useState('');
  const [page, setPage] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const PAGE = 5;
  // Toutes les destinations qui correspondent, par ordre de pertinence ; on les montre 5 par 5.
  const { results: all, understood } = useMemo(() => suggestDestinations(q, 50), [q]);
  const pages = Math.max(1, Math.ceil(all.length / PAGE));
  const results = all.slice((page % pages) * PAGE, (page % pages) * PAGE + PAGE);
  const typed = q.trim().length >= 3;
  const change = (v: string) => { setQ(v); setPage(0); };
  async function choose(d: Destination) {
    await onPick(d);
    setPicked(d.key);
  }

  return (
    <Card>
      <Text style={[type.label, { marginBottom: space.sm }]}>{title}</Text>
      <Field label="Vos envies" value={q} onChangeText={change} placeholder="En famille, musées en Europe…" returnKeyType="search"
        hint="Qui part, ce que vous aimez, un continent, une saison, un budget." />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: space.sm }} contentContainerStyle={{ gap: 8 }}>
        {EXAMPLE_QUERIES.map((e) => <Chip key={e} label={e} selected={q === e} onPress={() => change(e)} />)}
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
            {picked === d.key ? (
              <View accessibilityLiveRegion="polite" style={{ marginTop: 6, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.lagoonSoft, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 }}>
                <Text style={{ fontFamily: fonts.bold, fontSize: 14, color: colors.lagoonInk }}>✓ Destination choisie</Text>
              </View>
            ) : (
              <Pressable accessibilityRole="button" accessibilityLabel={`${pickLabel} : ${d.name}`} onPress={() => choose(d)} style={{ marginTop: 6, alignSelf: 'flex-start', paddingVertical: 6 }}>
                <Text style={{ fontFamily: fonts.bold, fontSize: 14, color: colors.primary }}>{pickLabel} ›</Text>
              </Pressable>
            )}
          </View>
        </View>
      ))}
      {results.length ? (
        <Text style={[type.small, { marginTop: space.xs }]}>Idées éditoriales Triply : budget sur place et saisons indicatifs, à vérifier avant de réserver.</Text>
      ) : null}
      {typed && pages > 1 ? (
        <Button label="Rechercher d’autres destinations" icon="refresh" variant="secondary" onPress={() => setPage((p) => p + 1)} style={{ marginTop: space.sm }}
          accessibilityHint={`Affiche d’autres idées (${all.length} destinations correspondent)`} />
      ) : null}
    </Card>
  );
}
