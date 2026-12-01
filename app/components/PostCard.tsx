import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import { Avatar, Button, Card } from '@/components/ui';
import { postPhotoUrl, type Post } from '@/lib/posts';
import { colors, space, type } from '@/lib/theme';

// Un récit publié : auteur, texte, photo, et voyage associé s'il est accessible.
export function PostCard({ post, onDelete }: { post: Post; onDelete?: () => void }) {
  const router = useRouter();
  const [photo, setPhoto] = useState<string | null>(null);
  const first = post.post_photos[0];

  useEffect(() => {
    let alive = true;
    setPhoto(null);
    if (first) postPhotoUrl(first.path).then((u) => { if (alive) setPhoto(u); });
    return () => { alive = false; };
  }, [first?.path]);

  const when = new Date(post.created_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });

  return (
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, marginBottom: space.sm }}>
        <Avatar path={post.author?.avatar_path} name={post.author?.display_name ?? '?'} size={36} />
        <View style={{ flex: 1 }}>
          <Text style={type.label}>{post.author?.display_name ?? 'Voyageur'}</Text>
          <Text style={type.small}>{when}</Text>
        </View>
      </View>
      {photo ? (
        <Image
          source={{ uri: photo }}
          accessibilityLabel="Photo du récit"
          style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: 12, backgroundColor: colors.chip, marginBottom: space.sm }}
          resizeMode="cover"
        />
      ) : null}
      <Text style={type.body}>{post.body}</Text>
      {post.trip ? (
        <Pressable accessibilityRole="link" accessibilityLabel={`Voir le voyage ${post.trip.title}`} onPress={() => router.push(`/trip/${post.trip!.id}`)} style={{ marginTop: space.sm }}>
          <Text style={[type.small, { color: colors.primary }]}>Voir le voyage : {post.trip.title}</Text>
        </Pressable>
      ) : null}
      {onDelete ? (
        <View style={{ marginTop: space.sm, alignItems: 'flex-start' }}>
          <Button label="Supprimer le récit" variant="ghost" small onPress={onDelete} />
        </View>
      ) : null}
    </Card>
  );
}
