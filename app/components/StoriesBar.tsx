import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Avatar } from '@/components/ui';
import type { StoryGroup } from '@/lib/stories';
import { colors, fonts, space, fieldShadow } from '@/lib/theme';

// Bandeau des stories en haut de l'accueil : « Votre story » puis les amis (anneau corail = pas encore vu).
export function StoriesBar({ groups, me, myName, myAvatar }: { groups: StoryGroup[]; me: string; myName: string; myAvatar: string | null }) {
  const router = useRouter();
  const mine = groups.find((g) => g.author.id === me);
  const others = groups.filter((g) => g.author.id !== me);
  const ring = (active: boolean) => ({
    padding: 2.5, borderRadius: 40, borderWidth: 2, borderColor: active ? colors.coral : 'transparent',
    backgroundColor: colors.card, ...(active ? {} : fieldShadow),
  });
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.md, paddingHorizontal: 4, paddingVertical: space.xs }} style={{ marginBottom: space.sm }}>
      <View style={{ alignItems: 'center', width: 72 }}>
        <Pressable accessibilityRole="button" accessibilityLabel={mine ? 'Voir ma story' : 'Ajouter une story'}
          onPress={() => router.push(mine ? { pathname: '/story/[id]', params: { id: me } } : '/story/new')}>
          <View style={ring(!!mine)}><Avatar path={myAvatar} name={myName} size={56} /></View>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Ajouter une story" onPress={() => router.push('/story/new')} hitSlop={8}
          style={{ position: 'absolute', right: 4, top: 44, width: 24, height: 24, borderRadius: 12, backgroundColor: colors.primary, borderWidth: 2, borderColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="add" size={16} color="#FFFFFF" />
        </Pressable>
        <Text numberOfLines={1} style={{ fontFamily: fonts.medium, fontSize: 12, color: colors.ink, marginTop: 4 }}>Votre story</Text>
      </View>
      {others.map((g) => (
        <Pressable key={g.author.id} accessibilityRole="button" accessibilityLabel={`Story de ${g.author.display_name}${g.unseen ? ', nouvelle' : ''}`}
          onPress={() => router.push({ pathname: '/story/[id]', params: { id: g.author.id } })} style={{ alignItems: 'center', width: 72 }}>
          <View style={ring(g.unseen)}><Avatar path={g.author.avatar_path} name={g.author.display_name} size={56} /></View>
          <Text numberOfLines={1} style={{ fontFamily: fonts.medium, fontSize: 12, color: colors.ink, marginTop: 4 }}>{g.author.display_name.split(' ')[0]}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}
