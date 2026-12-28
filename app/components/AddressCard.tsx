import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { Avatar, Stars } from '@/components/ui';
import type { OtherView } from '@/lib/companions';
import { categoryOf, mapsUrl, partnerLinks, priceText, SLOT_LABEL, verdictOf, type Slot } from '@/lib/addresses';
import { colors, fonts, radius, space, type } from '@/lib/theme';

// Une adresse notée d'un voyage raconté : type, nom, note, verdict, ce qui était bien / moins bien,
// prix, et liens (Google Maps, site du lieu, partenaires).
export interface AddressRow {
  id: string; title: string; slot: string; category?: string | null;
  rating?: number | null; verdict?: string | null; pros?: string | null; cons?: string | null; link?: string | null;
  review?: string | null; actual_cost?: { amount: number; unit?: string | null } | null;
  places?: { name: string; address?: string | null; external_id?: string | null; provider?: string | null } | null;
}

export function AddressCard({ a, n, city, onEdit, onUp, onDown, onPress, photos, onPhoto, onAddPhotos, others }: {
  a: AddressRow; n: number; city: string | null; photos?: { id: string; url?: string }[]; onPhoto?: (index: number) => void; onAddPhotos?: () => void;
  onEdit?: () => void; onUp?: (() => void) | null; onDown?: (() => void) | null; onPress?: () => void;
  /** Avis des compagnons de voyage sur cette même adresse. */
  others?: OtherView[];
}) {
  const cat = categoryOf(a.category);
  const v = verdictOf(a.verdict);
  // Le nom saisi pour l'adresse (titre) prime sur le nom du lieu partagé.
  const name = a.title || a.places?.name || '';
  const where = a.places?.address ?? city;
  const google = a.places?.provider === 'google' ? a.places.external_id : null;
  const links = [
    { label: 'Google Maps', icon: 'navigate-outline' as const, url: mapsUrl(name, city, google) },
    ...(a.link ? [{ label: 'Site du lieu', icon: 'globe-outline' as const, url: a.link }] : []),
    ...partnerLinks(a.category, name, city).map((p) => ({ label: p.label, icon: 'open-outline' as const, url: p.url })),
  ];
  const price = priceText(a.actual_cost);

  return (
    <View style={{ paddingVertical: space.md, borderTopWidth: 1, borderTopColor: colors.line }}>
      <Pressable onPress={onPress} disabled={false} accessibilityRole={onPress ? 'button' : undefined} accessibilityLabel={onPress ? `Voir ${name} sur la carte` : undefined}
        style={{ flexDirection: 'row', gap: space.sm }}>
        <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center', marginTop: 2 }}>
          <Text style={{ color: '#FFFFFF', fontFamily: fonts.bold, fontSize: 13 }}>{n}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[type.small, { fontFamily: fonts.semibold, color: colors.muted }]}>
            {cat ? cat.label : 'Adresse'} · {SLOT_LABEL[a.slot as Slot] ?? ''}
          </Text>
          <Text style={{ fontFamily: fonts.semibold, fontSize: 17, color: colors.ink }}>{name}</Text>
          {where && where !== city ? <Text style={type.small} numberOfLines={2}>{where}</Text> : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
            {a.rating ? <Stars value={a.rating} size={16} label={`Note de ${name}`} /> : null}
            {v ? (
              <View style={{ backgroundColor: v.bg, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 }}>
                <Text style={{ fontFamily: fonts.bold, fontSize: 13, color: v.color }}>{v.emoji} {v.short}</Text>
              </View>
            ) : null}
            {price ? <Text style={[type.small, { color: colors.ink }]}>{price}</Text> : null}
          </View>
        </View>
        {onEdit ? (
          <Pressable accessibilityRole="button" accessibilityLabel={`Modifier ${name}`} onPress={onEdit} hitSlop={8}
            style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="create-outline" size={22} color={colors.primary} />
          </Pressable>
        ) : null}
      </Pressable>

      {a.pros || a.cons || a.review ? (
        <View style={{ marginLeft: 38, marginTop: space.sm, gap: 4 }}>
          {a.pros ? <Text style={[type.body, { color: colors.ink }]}><Text style={{ fontFamily: fonts.bold, color: '#0B6B4F' }}>+ </Text>{a.pros}</Text> : null}
          {a.cons ? <Text style={[type.body, { color: colors.ink }]}><Text style={{ fontFamily: fonts.bold, color: '#A12A1A' }}>− </Text>{a.cons}</Text> : null}
          {a.review && !a.pros && !a.cons ? <Text style={[type.body, { color: colors.ink }]}>« {a.review} »</Text> : null}
        </View>
      ) : null}

      {others?.length ? (
        <View style={{ marginLeft: 38, marginTop: space.sm, gap: 6 }}>
          {others.map((o) => {
            const ov = verdictOf(o.verdict);
            const text = o.review ?? [o.pros ? `+ ${o.pros}` : null, o.cons ? `− ${o.cons}` : null].filter(Boolean).join('  ');
            return (
              <View key={o.tripId} style={{ flexDirection: 'row', gap: 8, backgroundColor: colors.bg, borderRadius: radius.md, padding: 8 }}>
                <Avatar path={o.who.avatar_path} name={o.who.display_name} size={26} />
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                    <Text style={[type.small, { fontFamily: fonts.bold, color: colors.ink }]}>Avis de {o.who.display_name.split(' ')[0]}</Text>
                    {o.rating ? <Stars value={o.rating} size={12} label={`Note de ${o.who.display_name}`} /> : null}
                    {ov ? <Text style={{ fontFamily: fonts.bold, fontSize: 12, color: ov.color }}>{ov.emoji} {ov.short}</Text> : null}
                  </View>
                  {text ? <Text style={[type.small, { color: colors.ink, marginTop: 2 }]} numberOfLines={3}>{text}</Text> : null}
                </View>
              </View>
            );
          })}
        </View>
      ) : null}

      {photos?.length || onAddPhotos ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginLeft: 38, marginTop: space.sm }} contentContainerStyle={{ gap: 8 }}>
          {(photos ?? []).map((ph, i) => (
            <Pressable key={ph.id} accessibilityRole="button" accessibilityLabel={`Photo ${i + 1} de ${name}`} onPress={() => onPhoto?.(i)}>
              <Image source={ph.url ? { uri: ph.url } : undefined} style={{ width: 132, height: 132, borderRadius: radius.md, backgroundColor: colors.chip }} contentFit="cover" />
            </Pressable>
          ))}
          {onAddPhotos ? (
            <Pressable accessibilityRole="button" accessibilityLabel={`Ajouter des photos de ${name}`} onPress={onAddPhotos}
              style={{ width: photos?.length ? 96 : undefined, paddingHorizontal: photos?.length ? 0 : 16, height: photos?.length ? 132 : 48, borderRadius: radius.md, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', gap: 4, flexDirection: photos?.length ? 'column' : 'row' }}>
              <Ionicons name="camera-outline" size={22} color={colors.ink} />
              <Text style={[type.small, { color: colors.ink, fontFamily: fonts.semibold }]}>{photos?.length ? 'Ajouter' : 'Ajouter des photos'}</Text>
            </Pressable>
          ) : null}
        </ScrollView>
      ) : null}

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginLeft: 38, marginTop: space.sm }}>
        {links.map((l) => (
          <Pressable key={l.label} accessibilityRole="link" onPress={() => Linking.openURL(l.url)}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 36, paddingHorizontal: 10, borderRadius: radius.md, backgroundColor: colors.chip }}>
            <Ionicons name={l.icon} size={15} color={colors.ink} />
            <Text style={{ fontFamily: fonts.semibold, fontSize: 13, color: colors.ink }}>{l.label}</Text>
          </Pressable>
        ))}
        {onUp !== undefined || onDown !== undefined ? (
          <View style={{ flexDirection: 'row', gap: 4, marginLeft: 'auto' }}>
            {onUp ? <MoveBtn icon="arrow-up" label="Monter" onPress={onUp} /> : null}
            {onDown ? <MoveBtn icon="arrow-down" label="Descendre" onPress={onDown} /> : null}
          </View>
        ) : null}
      </View>
    </View>
  );
}

function MoveBtn({ icon, label, onPress }: { icon: 'arrow-up' | 'arrow-down'; label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={4}
      style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colors.chip, alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name={icon} size={16} color={colors.ink} />
    </Pressable>
  );
}
