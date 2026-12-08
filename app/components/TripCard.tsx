import { Link } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { formatDateRange, t } from '@/lib/i18n';
import { colors, fonts, radius, shadow, space, type } from '@/lib/theme';
import type { Trip } from '@/lib/types';
import { tripPhotosCached, type TripPhoto } from '@/lib/tripPhotos';
import { Shade, sceneFor } from './Scene';
import { TripGallery } from './TripGallery';
import { Avatar, Certified } from './ui';

export function tripScene(trip: Trip) {
  const stops = (trip.trip_stops ?? []).slice().sort((a, b) => a.position - b.position);
  return sceneFor(stops[0]?.label ?? trip.title, stops[0]?.country_code);
}

export function TripCard({ trip, showOwner }: { trip: Trip; showOwner?: boolean }) {
  const stops = (trip.trip_stops ?? []).slice().sort((a, b) => a.position - b.position);
  const where = stops.map((s) => s.label).join(' → ') || 'Destination à définir';
  const [photos, setPhotos] = useState<TripPhoto[]>([]);
  useEffect(() => { let alive = true; tripPhotosCached(trip.id).then((p) => { if (alive) setPhotos(p.slice(0, 10)); }); return () => { alive = false; }; }, [trip.id]);
  return (
    <Link href={`/trip/${trip.id}`} asChild>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={`${trip.title}, ${where}`}
        // Style fixe (pas de fonction) : avec <Link asChild>, le web n'applique pas un style calculé.
        style={{ backgroundColor: colors.card, borderRadius: radius.xl, marginBottom: space.lg, overflow: 'hidden', ...shadow }}
      >
        <TripGallery trip={trip} photos={photos} overlay={<>
          {showOwner && trip.owner ? (
            <View style={{ position: 'absolute', top: 12, left: 12, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: 'rgba(20,33,61,.55)', borderRadius: 999, paddingRight: 10, padding: 3 }}>
              <Avatar path={trip.owner.avatar_path} name={trip.owner.display_name} size={26} />
              <Text style={{ color: '#FFFFFF', fontFamily: fonts.semibold, fontSize: 13 }}>{trip.owner.display_name}</Text>
              {trip.owner.is_creator ? <Certified size={15} /> : null}
            </View>
          ) : null}
          <Shade>
            <Text style={{ color: '#FFFFFF', fontFamily: fonts.display, fontSize: 22 }} numberOfLines={1}>{trip.title}</Text>
          </Shade>
        </>} />
        <View style={{ paddingHorizontal: space.lg, paddingVertical: space.md }}>
          <Text style={[type.strong, { fontFamily: fonts.semibold }]} numberOfLines={1}>{where}</Text>
          <Text style={type.small}>
            {formatDateRange(trip.start_date, trip.end_date)} · {t.visibility[trip.visibility]}
            {trip.kind === 'past' ? ' · Voyage réalisé' : ''}{trip.status === 'draft' ? ' · Brouillon' : ''}{trip.rating ? ` · ★ ${trip.rating}/5` : ''}
          </Text>
        </View>
      </Pressable>
    </Link>
  );
}

export const TRIP_SELECT =
  'id, owner_id, title, summary, start_date, end_date, date_flexibility, preferences, visibility, status, kind, cover_path, cover_source, hide_scene, created_at, rating, reviewed_at, ' +
  'trip_stops(id, trip_id, position, label, country_code, lat, lng, arrive_on, leave_on, transport_to_next, transports_to_next), ' +
  'owner:profiles!trips_owner_id_fkey(id, username, display_name, avatar_path, is_creator, updated_at)';
