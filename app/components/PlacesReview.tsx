import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { Linking, Pressable, Text, View } from 'react-native';
import { PlaceSearchField } from '@/components/PlaceSearchField';
import { Card } from '@/components/ui';
import { categoryOf, mapsUrl, verdictOf } from '@/lib/addresses';
import { categoryFromTypes } from '@/lib/photoTrip';
import type { Found, PlaceStop } from '@/lib/narrate';
import { colors, fieldShadow, fonts, radius, space, type } from '@/lib/theme';
import { MAX_PHOTOS_PER_ADDRESS, pickTripPhotos } from '@/lib/tripPhotos';

// Liste des adresses trouvées par l'IA : on garde ou non, on vérifie sur Google, on ajoute des photos, on choisit le jour.
export function PlacesReview({ items, set, onMerge, days, dayIndexOf, stopOf }: {
  items: Found[]; set: (i: number, patch: Partial<Found>) => void; onMerge?: (i: number) => void;
  days: { index: number; short: string; label: string }[];
  dayIndexOf: (f: Found) => number | undefined; stopOf: (f: Found) => PlaceStop | undefined;
}) {
  return (
    <>
          {items.map((f, i) => {
            const cat = categoryOf(f.category);
            const v = verdictOf(f.verdict);
            const di = dayIndexOf(f);
            const st = stopOf(f);
            return (
              <Card key={i} style={{ opacity: f.keep ? 1 : 0.5 }}>
                <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: f.keep }} accessibilityLabel={`Garder ${f.name}`} onPress={() => set(i, { keep: !f.keep })}
                  style={{ flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' }}>
                  <Ionicons name={f.keep ? 'checkmark-circle' : 'ellipse-outline'} size={26} color={f.keep ? colors.ink : '#B8B2A8'} />
                  <View style={{ flex: 1 }}>
                    <Text style={[type.small, { fontFamily: fonts.semibold }]}>{cat?.label ?? 'Adresse'}{f.city ? ` · ${f.city}` : ''}</Text>
                    <Text style={{ fontFamily: fonts.semibold, fontSize: 17, color: colors.ink }}>{f.name}</Text>
                    {f.uncertain ? <Text style={{ fontFamily: fonts.bold, fontSize: 12, color: '#C2410C', marginTop: 2 }}>⚠️ À vérifier : cette photo est peut-être à côté de ce lieu</Text> : null}
                    {v ? <Text style={{ fontFamily: fonts.bold, fontSize: 13, color: v.color, marginTop: 2 }}>{v.emoji} {v.short}{f.rating ? ` · ${f.rating}/5` : ''}</Text> : null}
                    {f.pros ? <Text style={[type.small, { color: colors.ink, marginTop: 2 }]}>+ {f.pros}</Text> : null}
                    {f.cons ? <Text style={[type.small, { color: colors.ink }]}>− {f.cons}</Text> : null}
                  </View>
                </Pressable>
                <GoogleCheck f={f} cityLabel={f.city ?? st?.label ?? null}
                  onEdit={() => set(i, { editing: !f.editing, query: f.query ?? f.name })} />
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginLeft: 34, marginTop: space.sm }}>
                  {(f.photos ?? []).map((u) => (
                    <View key={u} style={{ width: 72, height: 72 }}>
                      <Image source={{ uri: u }} style={{ width: 72, height: 72, borderRadius: radius.md, backgroundColor: colors.chip }} contentFit="cover" accessibilityLabel={`Photo de ${f.name}`} />
                      <Pressable accessibilityRole="button" accessibilityLabel="Retirer cette photo" hitSlop={10} onPress={() => set(i, { photos: (f.photos ?? []).filter((x) => x !== u) })}
                        style={{ position: 'absolute', top: 3, right: 3, width: 22, height: 22, borderRadius: 11, backgroundColor: 'rgba(20,33,61,.65)', alignItems: 'center', justifyContent: 'center' }}>
                        <Ionicons name="close" size={14} color="#FFFFFF" />
                      </Pressable>
                    </View>
                  ))}
                  {(f.photos?.length ?? 0) < MAX_PHOTOS_PER_ADDRESS ? (
                    <Pressable accessibilityRole="button" accessibilityLabel={`Ajouter des photos de ${f.name}`}
                      onPress={async () => {
                        const got = await pickTripPhotos(MAX_PHOTOS_PER_ADDRESS - (f.photos?.length ?? 0));
                        if (got.length) set(i, { photos: [...(f.photos ?? []), ...got.map((x) => x.uri)], keep: true });
                      }}
                      style={{ height: 72, paddingHorizontal: 14, borderRadius: radius.md, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center', gap: 2, ...fieldShadow }}>
                      <Ionicons name="camera-outline" size={22} color={colors.ink} />
                      <Text style={[type.small, { fontSize: 12, color: colors.ink }]}>{f.photos?.length ? 'Ajouter' : 'Photos'}</Text>
                    </Pressable>
                  ) : null}
                </View>
                {f.alts?.length && !f.editing ? (
                  <View style={{ marginLeft: 34, marginTop: space.sm }}>
                    <Text style={type.small}>Pas le bon ? Aussi à cet endroit :</Text>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
                      {f.alts.map((a) => (
                        <Pressable key={a.googleId} accessibilityRole="button" accessibilityLabel={`Choisir ${a.name}`}
                          onPress={() => set(i, {
                            name: a.name, category: a.category, keep: true, uncertain: false,
                            g: a.placeId ? { status: 'found', placeId: a.placeId, googleId: a.googleId, address: a.address } : f.g,
                            alts: [{ name: f.name, placeId: f.g?.placeId ?? null, googleId: f.g?.googleId ?? '', address: f.g?.address ?? null, category: f.category },
                              ...(f.alts ?? []).filter((x) => x.googleId !== a.googleId)].filter((x) => x.googleId),
                          })}
                          style={{ minHeight: 34, paddingHorizontal: 12, borderRadius: radius.pill, justifyContent: 'center', backgroundColor: colors.chip }}>
                          <Text style={{ fontFamily: fonts.semibold, fontSize: 13, color: colors.ink }} numberOfLines={1}>{a.name}</Text>
                        </Pressable>
                      ))}
                    </View>
                  </View>
                ) : null}
                {onMerge && i > 0 ? (
                  <Pressable accessibilityRole="button" onPress={() => onMerge(i)} hitSlop={6}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 36, marginLeft: 34 }}>
                    <Ionicons name="git-merge-outline" size={15} color={colors.lagoonDark} />
                    <Text style={{ fontFamily: fonts.semibold, fontSize: 14, color: colors.lagoonDark }}>Même endroit que l’adresse au-dessus : fusionner</Text>
                  </Pressable>
                ) : null}
                {f.editing ? (
                  <View style={{ marginLeft: 34, marginTop: space.sm }}>
                    <PlaceSearchField autoSearch label="Chercher le bon lieu sur Google" value={f.query ?? f.name} near={null}
                      cc={st?.country_code ?? null}
                      onChangeText={(v) => set(i, { query: v })}
                      onPicked={(r) => set(i, { name: r.name, category: categoryFromTypes(r.types), editing: false, keep: true, uncertain: false,
                        g: r.placeId ? { status: 'found', placeId: r.placeId, googleId: null, address: r.address } : { status: 'missing' } })} />
                  </View>
                ) : null}
                {days.length > 1 ? (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: space.sm, marginLeft: 34 }}>
                    {days.map((x) => (
                      <Pressable key={x.index} accessibilityRole="radio" accessibilityState={{ selected: di === x.index }} accessibilityLabel={x.label} onPress={() => set(i, { day: x.index })}
                        style={{ minHeight: 34, paddingHorizontal: 12, borderRadius: radius.pill, justifyContent: 'center', backgroundColor: di === x.index ? colors.ink : colors.chip }}>
                        <Text style={{ fontFamily: fonts.semibold, fontSize: 13, color: di === x.index ? '#FFFFFF' : colors.ink }}>{x.short}</Text>
                      </Pressable>
                    ))}
                  </View>
                ) : null}
              </Card>
            );
          })}
    </>
  );
}

// Ligne « vérifié sur Google » sous chaque adresse trouvée par l'IA.
export function GoogleCheck({ f, cityLabel, onEdit }: { f: Found; cityLabel: string | null; onEdit: () => void }) {
  const g = f.g;
  if (!g || g.status === 'off') return null;
  const link = (label: string, icon: 'navigate-outline' | 'search', onPress: () => void) => (
    <Pressable accessibilityRole="link" onPress={onPress} hitSlop={6} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 36 }}>
      <Ionicons name={icon} size={15} color={colors.lagoonDark} />
      <Text style={{ fontFamily: fonts.semibold, fontSize: 14, color: colors.lagoonDark }}>{label}</Text>
    </Pressable>
  );
  return (
    <View style={{ marginLeft: 34, marginTop: space.sm }}>
      {g.status === 'loading' ? <Text style={type.small}>Recherche sur Google…</Text> : null}
      {g.status === 'found' ? (
        <View style={{ flexDirection: 'row', gap: 6, alignItems: 'flex-start' }}>
          <Ionicons name="location" size={16} color={colors.ink} style={{ marginTop: 2 }} />
          <Text style={[type.small, { flex: 1, color: colors.ink }]} numberOfLines={2}>{g.address ?? 'Trouvé sur Google'}</Text>
        </View>
      ) : null}
      {g.status === 'missing' ? <Text style={type.small}>Pas trouvé automatiquement sur Google.</Text> : null}
      {g.status !== 'loading' ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: space.md }}>
          {g.status === 'found' ? link('Voir sur Google Maps', 'navigate-outline', () => Linking.openURL(mapsUrl(f.name, g.address ?? cityLabel, g.googleId))) : null}
          {link(f.editing ? 'Fermer la recherche' : g.status === 'found' ? 'Pas le bon lieu ?' : 'Chercher sur Google', 'search', onEdit)}
        </View>
      ) : null}
    </View>
  );
}

