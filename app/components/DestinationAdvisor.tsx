import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Scene } from '@/components/Scene';
import { Button, Card, Chip, Field } from '@/components/ui';
import { destinationByKey, EXAMPLE_QUERIES, LEG_LABEL, suggestDestinations, suggestRoadTrips, type Destination, type RoadTrip } from '@/lib/destinations';
import { colors, fonts, space, type } from '@/lib/theme';

// Conseil de destinations à partir de mots-clés (« en famille, musées en Europe »).
// Recherche locale dans le catalogue FriendTrip : instantanée, gratuite, sans IA.
export function DestinationAdvisor({ onPick, onPickRoadTrip, roadTripOnly = false, pickLabel = 'Choisir cette destination', title = 'Pas d’idée ? Dites-nous ce qui vous fait envie' }: {
  onPick: (d: Destination) => void | Promise<void>;
  onPickRoadTrip?: (t: RoadTrip) => void | Promise<void>;
  /** Mode road trip : seulement des itinéraires de villes reliées, avec limite de route en voiture. */
  roadTripOnly?: boolean;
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
  const [maxCar, setMaxCar] = useState<number | null>(4);
  const [plane, setPlane] = useState(true);
  const [tripPage, setTripPage] = useState(0);
  const allTrips = useMemo(() => (onPickRoadTrip
    ? suggestRoadTrips(q, roadTripOnly ? 50 : 3, roadTripOnly ? { force: true, maxCarHours: maxCar, allowPlane: plane } : {})
    : []), [q, onPickRoadTrip, roadTripOnly, maxCar, plane]);
  const TRIP_PAGE = 4;
  const tripPages = Math.max(1, Math.ceil(allTrips.length / TRIP_PAGE));
  const trips = roadTripOnly ? allTrips.slice((tripPage % tripPages) * TRIP_PAGE, (tripPage % tripPages) * TRIP_PAGE + TRIP_PAGE) : allTrips;
  const change = (v: string) => { setQ(v); setPage(0); setTripPage(0); };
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
      <Text style={[type.label, { marginBottom: space.sm }]}>{roadTripOnly ? 'Idées de road trips déjà tracés' : title}</Text>
      <Field label="Vos envies" value={q} onChangeText={change} placeholder={roadTripOnly ? 'En famille en Europe, Japon, Italie…' : 'En famille, musées en Europe…'} returnKeyType="search"
        hint={roadTripOnly ? 'Un pays, un continent, qui part, ce que vous aimez.' : 'Qui part, ce que vous aimez, un continent, une saison, un budget.'} />
      {roadTripOnly ? (
        <>
          <Text style={[type.small, { marginBottom: 4 }]}>Route en voiture, au maximum par trajet</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: space.xs }}>
            {[3, 4, 5, 6].map((h) => <Chip key={h} label={`${h} h`} selected={maxCar === h} onPress={() => { setMaxCar(h); setTripPage(0); }} />)}
            <Chip label="Peu importe" selected={maxCar === null} onPress={() => { setMaxCar(null); setTripPage(0); }} />
          </View>
          <Text style={[type.small, { marginBottom: 4 }]}>Avion entre deux étapes</Text>
          <View style={{ flexDirection: 'row', marginBottom: space.sm }}>
            <Chip label="D’accord" selected={plane} onPress={() => { setPlane(true); setTripPage(0); }} />
            <Chip label="Pas d’avion" selected={!plane} onPress={() => { setPlane(false); setTripPage(0); }} />
          </View>
        </>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: space.sm }} contentContainerStyle={{ gap: 8 }}>
          {EXAMPLE_QUERIES.map((e) => <Chip key={e} label={e} selected={q === e} onPress={() => change(e)} />)}
        </ScrollView>
      )}

      {roadTripOnly && !trips.length ? (
        <Text style={type.small}>Aucun road trip déjà tracé ne correspond. Essayez une limite de route plus longue, ou demandez un road trip sur mesure à l’IA ci-dessous.</Text>
      ) : null}
      {!roadTripOnly && typed && !understood && !trips.length ? (
        <Text style={type.small}>Essayez avec des mots comme « famille », « plage », « musées », « Asie », « hiver » ou « petit budget ».</Text>
      ) : null}
      {!roadTripOnly && typed && understood && !results.length && !trips.length ? (
        <Text style={type.small}>Aucune destination du catalogue ne correspond à tout cela. Retirez un critère pour voir plus d’idées.</Text>
      ) : null}

      {(typed || roadTripOnly) && trips.length ? (
        <View style={{ marginBottom: space.sm }}>
          {roadTripOnly ? null : <Text style={[type.label, { marginTop: space.xs }]}>Road trips possibles</Text>}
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
          {roadTripOnly && tripPages > 1 ? (
            <Button label="Voir d’autres road trips" icon="refresh" variant="secondary" onPress={() => setTripPage((p) => p + 1)} style={{ marginTop: space.sm }} />
          ) : null}
          {!roadTripOnly && results.length ? <Text style={[type.label, { marginTop: space.md }]}>Destinations</Text> : null}
        </View>
      ) : null}

      {(roadTripOnly ? [] : results).map(({ destination: d, reasons }) => (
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
      {!roadTripOnly && results.length ? (
        <Text style={[type.small, { marginTop: space.xs }]}>Idées éditoriales FriendTrip : budget sur place et saisons indicatifs, à vérifier avant de réserver.</Text>
      ) : null}
      {!roadTripOnly && typed && pages > 1 ? (
        <Button label="Rechercher d’autres destinations" icon="refresh" variant="secondary" onPress={() => setPage((p) => p + 1)} style={{ marginTop: space.sm }}
          accessibilityHint={`Affiche d’autres idées (${all.length} destinations correspondent)`} />
      ) : null}
    </Card>
  );
}
