import { Link } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import type { Person } from '@/lib/social';
import { colors, fonts, type } from '@/lib/theme';
import { Avatar, Certified } from './ui';

export function PersonRow({ person, subtitle, right }: { person: Person; subtitle?: string; right?: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 }}>
      <Link href={`/user/${person.id}`} asChild>
        <Pressable accessibilityRole="link" accessibilityLabel={`Profil de ${person.display_name}`} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 }}>
          <Avatar path={person.avatar_path} name={person.display_name} size={48} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Text style={[type.strong, { flexShrink: 1 }]} numberOfLines={1}>{person.display_name}</Text>
              {person.is_creator ? <Certified size={16} /> : null}
            </View>
            <Text style={[type.small, { fontFamily: fonts.medium }]} numberOfLines={1}>
              {subtitle ?? `@${person.username}${person.is_private ? ' · profil privé' : ''}`}
            </Text>
          </View>
        </Pressable>
      </Link>
      {right}
    </View>
  );
}

export const personDivider = { borderBottomWidth: 1, borderBottomColor: colors.line };
