import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BackHeader } from '@/components/Header';
import { Avatar, ErrorText } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import {
  loadThread, markRead, MAX_MESSAGE, sendMessage, sharedPosts, subscribeThread, type DmMessage, type SharedPost,
} from '@/lib/messages';
import type { Person } from '@/lib/social';
import { colors, fonts, space, type } from '@/lib/theme';

function time(iso: string) {
  return new Date(iso).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

// Une conversation privée avec un ami. ?post= joint une publication (répondre à un récit ou le partager).
export default function Conversation() {
  const router = useRouter();
  const { session } = useAuth();
  const me = session!.user.id;
  const { id, post } = useLocalSearchParams<{ id: string; post?: string }>();
  const [other, setOther] = useState<Person | null>(null);
  const [messages, setMessages] = useState<DmMessage[]>([]);
  const [posts, setPosts] = useState<Map<string, SharedPost>>(new Map());
  const [attached, setAttached] = useState<string | null>(post ? String(post) : null);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const scroller = useRef<{ scrollToEnd: (o?: { animated?: boolean }) => void } | null>(null);

  const refreshPosts = useCallback(async (list: DmMessage[], extra?: string | null) => {
    const ids = list.map((m) => m.post_id).filter((x): x is string => !!x);
    if (extra) ids.push(extra);
    setPosts(await sharedPosts(ids));
  }, []);

  useEffect(() => {
    if (!id) return;
    let alive = true;
    loadThread(String(id), me).then(async (r) => {
      if (!alive) return;
      setOther(r.other); setMessages(r.messages); setLoaded(true);
      await refreshPosts(r.messages, post ? String(post) : null);
      markRead(String(id));
    });
    const stop = subscribeThread(String(id), (m) => {
      setMessages((cur) => (cur.some((x) => x.id === m.id) ? cur : [...cur, m]));
      if (m.post_id) refreshPosts([m]).then(() => undefined);
      if (m.sender_id !== me) markRead(String(id));
    });
    return () => { alive = false; stop(); };
  }, [id, me, post, refreshPosts]);

  async function send() {
    if (busy || (!draft.trim() && !attached)) return;
    setError(null); setBusy(true);
    try {
      const m = await sendMessage(String(id), me, draft, attached);
      setMessages((cur) => (cur.some((x) => x.id === m.id) ? cur : [...cur, m]));
      setDraft(''); setAttached(null);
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
          {messages.map((m) => {
            const mine = m.sender_id === me;
            const p = m.post_id ? posts.get(m.post_id) : null;
            return (
              <View key={m.id} style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '82%' }}>
                <View style={{ backgroundColor: mine ? colors.primary : colors.card, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10, borderWidth: mine ? 0 : 1, borderColor: colors.line }}>
                  {m.post_id ? (
                    <View style={{ borderLeftWidth: 3, borderLeftColor: mine ? 'rgba(255,255,255,.7)' : colors.primary, paddingLeft: 8, marginBottom: m.body ? 6 : 0 }}>
                      <Text style={{ fontFamily: fonts.semibold, fontSize: 12, color: mine ? '#FFFFFF' : colors.muted }}>
                        {p ? `Publication de ${p.author?.display_name ?? 'un voyageur'}` : 'Publication non disponible'}
                      </Text>
                      {p ? <Text numberOfLines={3} style={{ fontSize: 13, color: mine ? '#FFFFFF' : colors.ink }}>{p.body}</Text> : null}
                    </View>
                  ) : null}
                  {m.body ? <Text style={{ fontSize: 15, color: mine ? '#FFFFFF' : colors.ink }}>{m.body}</Text> : null}
                </View>
                <Text style={[type.small, { fontSize: 11, alignSelf: mine ? 'flex-end' : 'flex-start', marginTop: 2 }]}>{time(m.created_at)}</Text>
              </View>
            );
          })}
        </ScrollView>

        <View style={{ borderTopWidth: 1, borderTopColor: colors.line, padding: space.sm, backgroundColor: colors.bg }}>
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
          <ErrorText>{error}</ErrorText>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
            <TextInput
              value={draft} onChangeText={setDraft} placeholder="Votre message…" placeholderTextColor={colors.muted}
              multiline maxLength={MAX_MESSAGE} accessibilityLabel="Votre message"
              style={{ flex: 1, minHeight: 44, maxHeight: 120, borderRadius: 22, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card, paddingHorizontal: 16, paddingTop: 11, paddingBottom: 11, fontSize: 15, color: colors.ink }}
            />
            <Pressable accessibilityRole="button" accessibilityLabel="Envoyer" onPress={send} disabled={busy || (!draft.trim() && !attached)}
              style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary, opacity: busy || (!draft.trim() && !attached) ? 0.4 : 1 }}>
              <Ionicons name="send" size={18} color="#FFFFFF" />
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
