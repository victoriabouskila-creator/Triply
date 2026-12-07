import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, Pressable, Text, TextInput, View } from 'react-native';
import { Avatar, Button, Card } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { startDm } from '@/lib/messages';
import { addComment, deleteComment, listComments, MAX_COMMENT, postPhotoUrl, setLike, type Comment, type Post } from '@/lib/posts';
import { colors, space, type, fieldShadow, radius } from '@/lib/theme';

// Un récit publié : auteur, texte, photo, voyage associé, « J'aime » et commentaires.
export function PostCard({ post, onDelete }: { post: Post; onDelete?: () => void }) {
  const router = useRouter();
  const { session } = useAuth();
  const me = session?.user.id;
  const [photo, setPhoto] = useState<string | null>(null);
  const first = post.post_photos[0];

  const [liked, setLiked] = useState(!!me && post.likes.some((l) => l.user_id === me));
  const [likeCount, setLikeCount] = useState(post.likes.length);
  const [commentCount, setCommentCount] = useState(post.comments.length);
  const [open, setOpen] = useState(false);
  const [comments, setComments] = useState<Comment[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  // Répondre en privé à l'auteur : ouvre la conversation avec la publication jointe (réservé aux amis).
  async function replyPrivately() {
    setErr(null);
    try {
      const t = await startDm(post.author_id);
      router.push({ pathname: '/messages/[id]', params: { id: t, post: post.id } });
    } catch {
      setErr('Les messages privés sont réservés aux amis. Vous pouvez commenter la publication.');
    }
  }

  useEffect(() => {
    let alive = true;
    setPhoto(null);
    if (first) postPhotoUrl(first.path).then((u) => { if (alive) setPhoto(u); });
    return () => { alive = false; };
  }, [first?.path]);

  async function toggleLike() {
    if (!me || busy) return;
    const was = liked;
    setBusy(true); setErr(null);
    setLiked(!was); setLikeCount((n) => n + (was ? -1 : 1));
    try {
      await setLike(post.id, me, !was);
    } catch (e) {
      setLiked(was); setLikeCount((n) => n + (was ? 1 : -1));
      setErr(e instanceof Error ? e.message : 'Action impossible.');
    } finally {
      setBusy(false);
    }
  }

  async function toggleComments() {
    const next = !open;
    setOpen(next);
    if (next && comments.length === 0 && commentCount > 0) {
      try { setComments(await listComments(post.id)); } catch (e) { setErr(e instanceof Error ? e.message : 'Commentaires indisponibles.'); }
    }
  }

  async function send() {
    const text = draft.trim();
    if (!text || !me || busy) return;
    if (text.length > MAX_COMMENT) { setErr(`Commentaire trop long (${MAX_COMMENT} caractères maximum).`); return; }
    setBusy(true); setErr(null);
    try {
      const c = await addComment(post.id, me, text);
      setComments((list) => [...list, c]);
      setCommentCount((n) => n + 1);
      setDraft('');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Commentaire non envoyé.');
    } finally {
      setBusy(false);
    }
  }

  async function removeComment(c: Comment) {
    setErr(null);
    try {
      await deleteComment(c.id);
      setComments((list) => list.filter((x) => x.id !== c.id));
      setCommentCount((n) => n - 1);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Suppression impossible.');
    }
  }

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

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.lg, marginTop: space.md }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={liked ? 'Retirer le j’aime' : 'J’aime ce récit'}
          accessibilityState={{ selected: liked, disabled: !me || busy }}
          onPress={toggleLike}
          disabled={!me || busy}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 }}
        >
          <Ionicons name={liked ? 'heart' : 'heart-outline'} size={22} color={liked ? colors.primary : colors.ink} />
          <Text style={type.small}>{likeCount}</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={open ? 'Masquer les commentaires' : 'Voir les commentaires'}
          accessibilityState={{ expanded: open }}
          onPress={toggleComments}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 }}
        >
          <Ionicons name="chatbubble-outline" size={20} color={colors.ink} />
          <Text style={type.small}>{commentCount}</Text>
        </Pressable>
        {me && post.author_id !== me ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Répondre en message privé" onPress={replyPrivately}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 }}>
            <Ionicons name="return-down-forward-outline" size={20} color={colors.ink} />
            <Text style={type.small}>Répondre</Text>
          </Pressable>
        ) : null}
        {me ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Envoyer à un ami" onPress={() => router.push({ pathname: '/messages/new', params: { post: post.id } })}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 }}>
            <Ionicons name="paper-plane-outline" size={20} color={colors.ink} />
          </Pressable>
        ) : null}
      </View>

      {open ? (
        <View style={{ marginTop: space.sm, gap: space.sm }}>
          {comments.map((c) => (
            <View key={c.id} style={{ flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' }}>
              <Avatar path={c.author?.avatar_path} name={c.author?.display_name ?? '?'} size={28} />
              <View style={{ flex: 1 }}>
                <Text style={type.small}><Text style={{ fontWeight: '700' }}>{c.author?.display_name ?? 'Voyageur'}</Text> {c.body}</Text>
                {c.author?.id === me ? (
                  <Pressable accessibilityRole="button" accessibilityLabel="Supprimer mon commentaire" onPress={() => removeComment(c)} style={{ minHeight: 32, justifyContent: 'center' }}>
                    <Text style={[type.small, { color: colors.primary }]}>Supprimer</Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          ))}
          {me ? (
            <View style={{ flexDirection: 'row', gap: space.sm, alignItems: 'center' }}>
              <TextInput
                value={draft}
                onChangeText={setDraft}
                placeholder="Écrire un commentaire…"
                accessibilityLabel="Votre commentaire"
                maxLength={MAX_COMMENT}
                style={{ flex: 1, borderRadius: radius.lg, ...fieldShadow, paddingHorizontal: 12, paddingVertical: 10, color: colors.ink, backgroundColor: colors.card }}
              />
              <Button label="Envoyer" small onPress={send} disabled={!draft.trim() || busy} />
            </View>
          ) : null}
        </View>
      ) : null}

      {err ? <Text style={[type.small, { color: colors.primary, marginTop: space.sm }]}>{err}</Text> : null}

      {onDelete ? (
        <View style={{ marginTop: space.sm, alignItems: 'flex-start' }}>
          <Button label="Supprimer le récit" variant="ghost" small onPress={onDelete} />
        </View>
      ) : null}
    </Card>
  );
}
