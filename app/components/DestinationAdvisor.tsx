import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Scene } from '@/components/Scene';
import { Button, Card, Chip, Field } from '@/components/ui';
import { destinationByKey, EXAMPLE_QUERIES, LEG_LABEL, suggestDestinations, suggestRoadTrips, type Destination, type RoadTrip } from '@/lib/destinations';
import { colors, fonts, space, type } from '@/lib/theme';

// Conseil de destinations à partir de mots-clés (« en famille, musées en Europe »).
// Recherche locale dans le catalogue Triply : instantanée, gratuite, sans IA.
export function DestinationAdvisor({ onPick, onPickRoadTrip, pickLabel = 'Choisir cette destination', title = 'Pas d’idée ? Dites-nous ce qui vous fait envie' }: {
  onPick: (d: Destination) => void | Promise<void>;
  onPickRoadTrip?: (t: RoadTrip) => void | Promise<void>;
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
  // Road trips : villes du catalogue reliées entre elles (si « road trip » est demandé ou si une ville citée en fait partie).
  const trips = useMemo(() => (onPickRoadTrip ? suggestRoadTrips(q, 3) : []), [q, onPickRoadTrip]);
  const change = (v: string) => { setQ(v); setPage(0); };
  async function chooseTrip(t: RoadTrip) {
    await onPickRoadTrip?.(t);
    setPicked(`rt:${t.key}`);
  }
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

      {typed && !understood && !trips.length ? (
        <Text style={type.small}>Essayez avec des mots comme « famille », « plage », « musées », « Asie », « hiver » ou « petit budget ».</Text>
      ) : null}
      {typed && understood && !results.length && !trips.length ? (
        <Text style={type.small}>Aucune destination du catalogue ne correspond à tout cela. Retirez un critère pour voir plus d’idées.</Text>
      ) : null}

      {typed && trips.length ? (
        <View style={{ marginBottom: space.sm }}>
          <Text style={[type.label, { marginTop: space.xs }]}>Road trips possibles</Text>
          {trips.map(({ trip: t }) => {
            const ds = t.stops.map(destinationByKey).filter((d): d is Destination => !!d);
            return (
              <View key={t.key} style={{ paddingVertical: space.md, borderTopWidth: 1, borderTopColor: colors.line }}>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  {ds.slice(0, 4).map((d) => (
                    <View key={d.key} style={{ flex: 1, maxWidth: 90 }}>
                      <Scene scene={d.scene} height={60} ratio={4 / 3} radius={10} />
                    </View>
                  ))}
                </View>
                <Text style={{ fontFamily: fonts.semibold, fontSize: 16, color: colors.ink, marginTop: space.sm }}>{t.name}</Text>
                <Text style={[type.small, { color: colors.ink }]}>{ds.map((d) => d.name).join(' → ')}</Text>
                <Text style={type.small}>{t.legs.map((l) => `${LEG_LABEL[l.mode]} ${l.time}`).join(' · ')} · {t.days}</Text>
                <Text style={[type.small, { marginTop: 2, color: colors.ink }]}>{t.pitch}</Text>
                {picked === `rt:${t.key}` ? (
                  <View accessibilityLiveRegion="polite" style={{ marginTop: 6, alignSelf: 'flex-start', backgroundColor: colors.lagoonSoft, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 }}>
                    <Text style={{ fontFamily: fonts.bold, fontSize: 14, color: colors.lagoonInk }}>✓ Road trip choisi</Text>
                  </View>
                ) : (
                  <Pressable accessibilityRole="button" accessibilityLabel={`Choisir le road trip ${t.name}`} onPress={() => chooseTrip(t)} style={{ marginTop: 6, alignSelf: 'flex-start', paddingVertical: 6 }}>
                    <Text style={{ fontFamily: fonts.bold, fontSize: 14, color: colors.primary }}>Choisir ce road trip ›</Text>
                  </Pressable>
                )}
              </View>
            );
          })}
          <Text style={[type.small, { marginTop: space.xs }]}>Durées de trajet indicatives, à vérifier avant de réserver.</Text>
          {results.length ? <Text style={[type.label, { marginTop: space.md }]}>Destinations</Text> : null}
        </View>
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
