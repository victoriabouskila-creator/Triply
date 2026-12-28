import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BackHeader } from '@/components/Header';
import { Avatar, ErrorText } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import {
  dmPhotoUrls, loadThread, subscribeReads, markRead, MAX_MESSAGE, sendMessage, sharedPosts, subscribeThread, uploadDmPhoto, type DmMessage, type SharedPost,
} from '@/lib/messages';
import { PhotoError, pickPhoto } from '@/lib/photos';
import type { Person } from '@/lib/social';
import { colors, fonts, radius, space, type, fieldShadow } from '@/lib/theme';

function time(iso: string) {
  return new Date(iso).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

// Une conversation privée avec un ami. ?post= joint une publication (répondre à un récit ou le partager).
export default function Conversation() {
  const router = useRouter();
  const { session } = useAuth();
  const me = session!.user.id;
  const { id, post, story } = useLocalSearchParams<{ id: string; post?: string; story?: string }>();
  const [other, setOther] = useState<Person | null>(null);
  const [messages, setMessages] = useState<DmMessage[]>([]);
  const [posts, setPosts] = useState<Map<string, SharedPost>>(new Map());
  const [attached, setAttached] = useState<string | null>(post ? String(post) : null);
  const [attachedStory, setAttachedStory] = useState<string | null>(story ? String(story) : null);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [otherReadAt, setOtherReadAt] = useState<string | null>(null);
  const [photo, setPhoto] = useState<{ uri: string; width: number; height: number } | null>(null);
  const [photoUrls, setPhotoUrls] = useState<Map<string, string>>(new Map());
  const { width: winW } = useWindowDimensions();
  const bubbleW = Math.min(winW, 480) * 0.62;
  const scroller = useRef<{ scrollToEnd: (o?: { animated?: boolean }) => void } | null>(null);

  const refreshPosts = useCallback(async (list: DmMessage[], extra?: string | null) => {
    const ids = list.map((m) => m.post_id).filter((x): x is string => !!x);
    if (extra) ids.push(extra);
    const found = await sharedPosts(ids);
    setPosts((cur) => new Map([...cur, ...found]));
    const paths = list.map((m) => m.photo_path).filter((x): x is string => !!x);
    if (paths.length) {
      const urls = await dmPhotoUrls(paths);
      setPhotoUrls((cur) => new Map([...cur, ...urls]));
    }
  }, []);

  useEffect(() => {
    if (!id) return;
    let alive = true;
    loadThread(String(id), me).then(async (r) => {
      if (!alive) return;
      setOther(r.other); setMessages(r.messages); setOtherReadAt(r.otherReadAt); setLoaded(true);
      await refreshPosts(r.messages, post ? String(post) : null);
      markRead(String(id));
    });
    const stop = subscribeThread(String(id), (m) => {
      setMessages((cur) => (cur.some((x) => x.id === m.id) ? cur : [...cur, m]));
      if (m.post_id || m.photo_path) refreshPosts([m]).then(() => undefined);
      if (m.sender_id !== me) markRead(String(id));
    });
    const stopReads = subscribeReads(String(id), me, setOtherReadAt);
    return () => { alive = false; stop(); stopReads(); };
  }, [id, me, post, refreshPosts]);

  async function choosePhoto() {
    setError(null);
    try {
      const p = await pickPhoto('library');
      if (p) setPhoto(p);
    } catch (e) {
      setError(e instanceof PhotoError ? e.message : 'Impossible d’ouvrir les photos.');
    }
  }

  const canSend = !busy && (!!draft.trim() || !!attached || !!attachedStory || !!photo);

  async function send() {
    if (!canSend) return;
    setError(null); setBusy(true);
    try {
      const path = photo ? await uploadDmPhoto(String(id), photo.uri) : null;
      const m = await sendMessage(String(id), me, draft, attached, path, attachedStory);
      setMessages((cur) => (cur.some((x) => x.id === m.id) ? cur : [...cur, m]));
      if (path && photo) setPhotoUrls((cur) => new Map(cur).set(path, photo.uri));
      setDraft(''); setAttached(null); setAttachedStory(null); setPhoto(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Message non envoyé.');
    } finally { setBusy(false); }
  }

  const attachedPost = attached ? posts.get(attached) : null;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top', 'left', 'right', 'bottom']}>
      <BackHeader title={other?.display_name ?? 'Conversation'} subtitle={other?.username ? `@${other.username}` : undefined} fallback="/messages"
        right={other ? <Pressable accessibilityRole="link" accessibilityLabel={`Profil de ${other.display_name}`} onPress={() => router.push(`/user/${other.id}`)}>
          <Avatar path={other.avatar_path} name={other.display_name} size={36} /></Pressable> : undefined} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView ref={scroller as never} contentContainerStyle={{ padding: space.md, gap: 8 }}
          onContentSizeChange={() => scroller.current?.scrollToEnd({ animated: false })}>
          {loaded && !messages.length ? (
            <Text style={[type.small, { textAlign: 'center', marginTop: space.xl }]}>Écrivez le premier message.</Text>
          ) : null}
          {messages.map((m, i) => {
            const mine = m.sender_id === me;
            const isLast = i === messages.length - 1;
            const seen = mine && isLast && !!otherReadAt && Date.parse(otherReadAt) >= Date.parse(m.created_at);
            const p = m.post_id ? posts.get(m.post_id) : null;
            return (
              <View key={m.id} style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '82%' }}>
                <View style={{ backgroundColor: mine ? colors.primary : colors.card, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10, ...(mine ? {} : fieldShadow) }}>
                  {m.post_id ? (
                    <View style={{ borderLeftWidth: 3, borderLeftColor: mine ? 'rgba(255,255,255,.7)' : colors.primary, paddingLeft: 8, marginBottom: m.body ? 6 : 0 }}>
                      <Text style={{ fontFamily: fonts.semibold, fontSize: 12, color: mine ? '#FFFFFF' : colors.muted }}>
                        {p ? `Publication de ${p.author?.display_name ?? 'un voyageur'}` : 'Publication non disponible'}
                      </Text>
                      {p ? <Text numberOfLines={3} style={{ fontSize: 13, color: mine ? '#FFFFFF' : colors.ink }}>{p.body}</Text> : null}
                    </View>
                  ) : null}
                  {m.story_id ? (
                    <Text style={{ fontFamily: fonts.semibold, fontSize: 13, color: mine ? '#FFFFFF' : colors.muted, marginBottom: m.body ? 6 : 0 }}>📸 Story partagée (visible 24 h)</Text>
                  ) : null}
                  {m.photo_path ? (
                    photoUrls.get(m.photo_path) ? (
                      <Image source={{ uri: photoUrls.get(m.photo_path) }} accessibilityLabel="Photo envoyée"
                        style={{ width: bubbleW, height: bubbleW * 0.75, borderRadius: 12, marginBottom: m.body ? 6 : 0, backgroundColor: colors.chip }} resizeMode="cover" />
                    ) : (
                      <View style={{ width: bubbleW, height: bubbleW * 0.75, borderRadius: 12, marginBottom: m.body ? 6 : 0, backgroundColor: colors.chip }} />
                    )
                  ) : null}
                  {m.body ? <Text style={{ fontSize: 15, color: mine ? '#FFFFFF' : colors.ink }}>{m.body}</Text> : null}
                </View>
                <Text style={[type.small, { fontSize: 11, alignSelf: mine ? 'flex-end' : 'flex-start', marginTop: 2 }]}>
                  {time(m.created_at)}{seen ? ` · Vu ${time(otherReadAt!)}` : ''}
                </Text>
              </View>
            );
          })}
        </ScrollView>

        <View style={{ borderTopWidth: 1, borderTopColor: colors.line, padding: space.sm, backgroundColor: colors.bg }}>
          {attachedStory ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: space.md, paddingVertical: 8, backgroundColor: colors.card, borderRadius: radius.md, marginBottom: space.xs }}>
              <Text style={[type.small, { flex: 1 }]}>Story jointe</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Retirer la story jointe" onPress={() => setAttachedStory(null)} style={{ padding: 4 }}>
                <Ionicons name="close" size={18} color={colors.ink} />
              </Pressable>
            </View>
          ) : null}
          {attached ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.chip, borderRadius: 12, padding: 8, marginBottom: 6 }}>
              <Ionicons name="newspaper-outline" size={18} color={colors.ink} />
              <Text numberOfLines={2} style={[type.small, { flex: 1, color: colors.ink }]}>
                {attachedPost ? `Réponse à : ${attachedPost.body}` : 'Publication jointe'}
              </Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Retirer la publication jointe" onPress={() => setAttached(null)} style={{ padding: 4 }}>
                <Ionicons name="close" size={18} color={colors.ink} />
              </Pressable>
            </View>
          ) : null}
          {photo ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 }}>
              <Image source={{ uri: photo.uri }} style={{ width: 64, height: 64, borderRadius: 10 }} accessibilityLabel="Photo à envoyer" />
              <Text style={[type.small, { flex: 1 }]}>Photo prête à être envoyée</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Retirer la photo" onPress={() => setPhoto(null)} style={{ padding: 6 }}>
                <Ionicons name="close" size={20} color={colors.ink} />
              </Pressable>
            </View>
          ) : null}
          <ErrorText>{error}</ErrorText>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
            <TextInput
              value={draft} onChangeText={setDraft} placeholder="Votre message…" placeholderTextColor={colors.muted}
              multiline maxLength={MAX_MESSAGE} accessibilityLabel="Votre message"
              style={{ flex: 1, minHeight: 44, maxHeight: 120, borderRadius: 22, ...fieldShadow, backgroundColor: colors.card, paddingHorizontal: 16, paddingTop: 11, paddingBottom: 11, fontSize: 16, color: colors.ink }}
            />
            <Pressable accessibilityRole="button" accessibilityLabel="Envoyer" onPress={send} disabled={!canSend}
              style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary, opacity: canSend ? 1 : 0.4 }}>
              <Ionicons name="send" size={18} color="#FFFFFF" />
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Ajouter une photo" onPress={choosePhoto} disabled={busy}
              style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.chip }}>
              <Ionicons name="image-outline" size={22} color={colors.ink} />
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
