import { Link } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { formatDateRange, t } from '@/lib/i18n';
import { colors, radius, space, type } from '@/lib/theme';
import type { Trip } from '@/lib/types';
import { Avatar } from './ui';

export function TripCard({ trip, showOwner }: { trip: Trip; showOwner?: boolean }) {
  const stops = (trip.trip_stops ?? []).slice().sort((a, b) => a.position - b.position);
  const where = stops.map((s) => s.label).join(' → ') || 'Destination à définir';
  return (
    <Link href={`/trip/${trip.id}`} asChild>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={`${trip.title}, ${where}`}
        style={({ pressed }) => ({
          backgroundColor: colors.card, borderRadius: radius.lg, marginBottom: space.md,
          overflow: 'hidden', opacity: pressed ? 0.9 : 1, borderWidth: 1, borderColor: colors.line,
        })}
      >
        {/* Couverture : photo du voyage en phase 3 ; bandeau coloré en attendant */}
        <View style={{ height: 96, backgroundColor: colors.primary, justifyContent: 'flex-end', padding: space.md }}>
          <Text style={{ color: '#fff', fontSize: 20, fontWeight: '700' }} numberOfLines={1}>{trip.title}</Text>
        </View>
        <View style={{ padding: space.md }}>
          <Text style={type.body} numberOfLines={1}>{where}</Text>
          <Text style={type.small}>
            {formatDateRange(trip.start_date, trip.end_date)} · {t.visibility[trip.visibility]}
            {trip.status === 'draft' ? ' · Brouillon' : ''}
          </Text>
          {showOwner && trip.owner ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: space.sm }}>
              <Avatar path={trip.owner.avatar_path} name={trip.owner.display_name} size={24} />
              <Text style={[type.small, { marginLeft: space.sm }]}>{trip.owner.display_name}</Text>
            </View>
          ) : null}
        </View>
      </Pressable>
    </Link>
  );
}

export const TRIP_SELECT =
  'id, owner_id, title, summary, start_date, end_date, visibility, status, cover_path, cover_source, created_at, ' +
  'trip_stops(id, trip_id, position, label, country_code, arrive_on, leave_on), ' +
  'owner:profiles!trips_owner_id_fkey(id, username, display_name, avatar_path, updated_at)';
