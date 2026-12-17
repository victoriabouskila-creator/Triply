import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { addTripToBoard, ensureIdeas, listMyBoards } from '@/lib/boards';
import { Image, Pressable, Text, TextInput, View } from 'react-native';
import { Avatar, Button } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { startDm } from '@/lib/messages';
import { addComment, deleteComment, listComments, MAX_COMMENT, postPhotoUrl, setLike, type Comment, type Post } from '@/lib/posts';
import { colors, fonts, space, type, fieldShadow, radius } from '@/lib/theme';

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
  const [saved, setSaved] = useState(false);

  // Voyage enregistré (♡) ou non : même règle que sur la page du voyage.
  useEffect(() => {
    if (!me || !post.trip) return;
    (async () => {
      try {
        const { data } = await supabase.from('saved_trips').select('trip_id').eq('trip_id', post.trip!.id).eq('user_id', me).maybeSingle();
        setSaved(!!data);
      } catch { /* pas bloquant */ }
    })();
  }, [me, post.trip?.id]);

  async function toggleSaveTrip() {
    if (!me || !post.trip) return;
    setErr(null);
    const tripId = post.trip.id;
    if (saved) {
      const { error } = await supabase.from('saved_trips').delete().eq('trip_id', tripId).eq('user_id', me);
      if (error) { setErr(error.message); return; }
      const mine = await listMyBoards(me);
      if (mine.length) await supabase.from('board_items').delete().eq('trip_id', tripId).in('board_id', mine.map((b) => b.id));
      setSaved(false);
    } else {
      const { error } = await supabase.from('saved_trips').insert({ trip_id: tripId, user_id: me });
      if (error) { setErr(error.message); return; }
      const ideas = await ensureIdeas(me);
      const added = await addTripToBoard(ideas.id, tripId);
      if (added.error) setErr(added.error);
      setSaved(true);
    }
  }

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
  const name = post.author?.username ?? 'voyageur';

  return (
    <View style={{ backgroundColor: colors.card, paddingBottom: space.md, borderBottomWidth: 1, borderBottomColor: colors.chip }}>
      {/* En-tête façon Instagram : avatar, @identifiant, date */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.md, paddingVertical: space.sm }}>
        <Avatar path={post.author?.avatar_path} name={post.author?.display_name ?? '?'} size={34} />
        <View style={{ flex: 1 }}>
          <Text style={[type.label, { fontWeight: '700' }]}>{name}</Text>
          {post.trip ? (
            <Pressable accessibilityRole="link" accessibilityLabel={`Voir le voyage ${post.trip.title}`} onPress={() => router.push(`/trip/${post.trip!.id}`)}>
              <Text style={[type.small, { color: colors.primary }]} numberOfLines={1}>{post.trip.title}</Text>
            </Pressable>
          ) : null}
        </View>
        <Text style={type.small}>{when}</Text>
      </View>

      {/* Photo pleine largeur, carrée */}
      {photo ? (
        <View>
          <Image
            source={{ uri: photo }}
            accessibilityLabel="Photo du récit"
            style={{ width: '100%', aspectRatio: 1, backgroundColor: colors.chip }}
            resizeMode="cover"
          />
          {post.trip ? (
            <View style={{ position: 'absolute', top: 0, left: 0, right: 0, paddingHorizontal: space.md, paddingVertical: space.sm, backgroundColor: 'rgba(20,33,61,0.45)' }}>
              <Text accessibilityRole="header" numberOfLines={2} style={{ fontFamily: fonts.display, fontSize: 20, color: '#FFFFFF' }}>{post.trip.title}</Text>
            </View>
          ) : null}
        </View>
      ) : null}

      {/* Rangée d'actions : cœur, commentaire, envoyer */}
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.sm, marginTop: 2 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={liked ? 'Retirer le j’aime' : 'J’aime ce récit'}
          accessibilityState={{ selected: liked, disabled: !me || busy }}
          onPress={toggleLike}
          disabled={!me || busy}
          hitSlop={6}
          style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
        >
          <Ionicons name={liked ? 'heart' : 'heart-outline'} size={26} color={liked ? colors.primary : colors.ink} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={open ? 'Masquer les commentaires' : 'Voir les commentaires'}
          accessibilityState={{ expanded: open }}
          onPress={toggleComments}
          hitSlop={6}
          style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
        >
          <Ionicons name="chatbubble-outline" size={24} color={colors.ink} />
        </Pressable>
        {me ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Envoyer à un ami" onPress={() => router.push({ pathname: '/messages/new', params: { post: post.id } })}
            hitSlop={6} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="paper-plane-outline" size={24} color={colors.ink} />
          </Pressable>
        ) : null}
        {me && post.author_id !== me ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Répondre en message privé" onPress={replyPrivately}
            hitSlop={6} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: space.sm }}>
            <Text style={[type.small, { color: colors.primary, fontWeight: '700' }]}>Répondre</Text>
          </Pressable>
        ) : null}
        {me && post.trip ? (
          <Pressable accessibilityRole="button" accessibilityLabel={saved ? 'Retirer le voyage de mes enregistrés' : 'Enregistrer le voyage'}
            accessibilityState={{ selected: saved }} onPress={toggleSaveTrip} hitSlop={6}
            style={{ marginLeft: 'auto', width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name={saved ? 'bookmark' : 'bookmark-outline'} size={24} color={saved ? colors.primary : colors.ink} />
          </Pressable>
        ) : null}
      </View>

      <View style={{ paddingHorizontal: space.md, gap: 4 }}>
        <Text style={[type.small, { fontWeight: '700' }]}>{likeCount} J’aime</Text>

        {post.body ? (
          <Text style={type.body}>
            <Text style={{ fontWeight: '700' }}>{name} </Text>{post.body}
          </Text>
        ) : null}

        {commentCount > 0 && !open ? (
          <Pressable accessibilityRole="button" onPress={toggleComments} style={{ minHeight: 32, justifyContent: 'center' }}>
            <Text style={[type.small, { color: colors.ink }]}>Voir les {commentCount} commentaire{commentCount > 1 ? 's' : ''}</Text>
          </Pressable>
        ) : null}

        {open ? (
          <View style={{ marginTop: 4, gap: space.sm }}>
            {comments.map((c) => (
              <View key={c.id} style={{ flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' }}>
                <Avatar path={c.author?.avatar_path} name={c.author?.display_name ?? '?'} size={26} />
                <View style={{ flex: 1 }}>
                  <Text style={type.small}><Text style={{ fontWeight: '700' }}>{c.author?.username ?? c.author?.display_name ?? 'voyageur'}</Text> {c.body}</Text>
                  {c.author?.id === me ? (
                    <Pressable accessibilityRole="button" accessibilityLabel="Supprimer mon commentaire" onPress={() => removeComment(c)} style={{ minHeight: 28, justifyContent: 'center' }}>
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
                  placeholder="Ajouter un commentaire…"
                  accessibilityLabel="Votre commentaire"
                  maxLength={MAX_COMMENT}
                  style={{ flex: 1, borderRadius: radius.lg, paddingHorizontal: 12, paddingVertical: 10, color: colors.ink, backgroundColor: colors.bg ?? colors.chip }}
                />
                <Button label="Publier" small onPress={send} disabled={!draft.trim() || busy} />
              </View>
            ) : null}
          </View>
        ) : null}

        {err ? <Text style={[type.small, { color: colors.primary, marginTop: 4 }]}>{err}</Text> : null}

        {onDelete ? (
          <View style={{ marginTop: space.xs, alignItems: 'flex-start' }}>
            <Button label="Supprimer le récit" variant="ghost" small onPress={onDelete} />
          </View>
        ) : null}
      </View>
    </View>
  );
}
