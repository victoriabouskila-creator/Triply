import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Platform, Text, TextInput, View } from 'react-native';
import { BackHeader } from '@/components/Header';
import { Button, Card, Chip, EmptyState, ErrorText, Screen } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { colors, space, type, fieldShadow, radius } from '@/lib/theme';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  proposal: { operations: Op[] } | null;
  proposal_status: 'proposed' | 'applied' | 'rejected' | null;
  created_at: string;
}

type Op =
  | { op: 'update_activity'; id: string; fields: Record<string, unknown> }
  | { op: 'delete_activity'; id: string }
  | { op: 'add_activity'; day_index: number; slot: string; title: string }
  | { op: 'add_friend'; day_index: number; slot: string; title: string; ami: string };

interface Version { id: string; reason: string | null; created_at: string }

const SLOT_LABEL: Record<string, string> = { morning: 'matin', lunch: 'déjeuner', afternoon: 'après-midi', dinner: 'dîner', evening: 'soirée' };
const SUGGESTIONS = ['Ajoute plus de shopping', 'Réduis le budget', 'Cette journée est trop chargée', 'Supprime les musées'];

// Décrit une opération en français, pour que le propriétaire sache exactement ce qui changera.
function describeOp(o: Op): string {
  if (o.op === 'add_friend') return `Ajouter « ${o.title} », recommandé par ${o.ami}, au jour ${o.day_index} (${SLOT_LABEL[o.slot] ?? o.slot})`;
  if (o.op === 'add_activity') return `Ajouter « ${o.title} » au jour ${o.day_index} (${SLOT_LABEL[o.slot] ?? o.slot})`;
  if (o.op === 'delete_activity') return 'Supprimer une activité';
  const t = typeof o.fields.title === 'string' ? ` : nouveau nom « ${o.fields.title} »` : '';
  return `Modifier une activité${t}`;
}

async function invoke(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke('trip-chat', { body });
  if (error) {
    let msg = 'Action impossible pour le moment. Réessayez.';
    try { const j = await (error as { context?: { json?: () => Promise<{ error?: string }> } }).context?.json?.(); if (j?.error) msg = j.error; } catch { /* message par défaut */ }
    throw new Error(msg);
  }
  if (data?.error) throw new Error(data.error as string);
  return data;
}

// Chat IA : le propriétaire décrit une modification, l'IA propose des changements ciblés, il valide ou refuse.
export default function TripChat() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useAuth();
  const me = session?.user.id;
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [versions, setVersions] = useState<Version[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!me || !id) return;
    const { data: conv } = await supabase.from('ai_conversations').select('id').eq('trip_id', id).eq('user_id', me).maybeSingle();
    if (conv) {
      const { data } = await supabase.from('ai_messages').select('id, role, content, proposal, proposal_status, created_at')
        .eq('conversation_id', conv.id).order('created_at', { ascending: true }).limit(100);
      setMessages((data as unknown as ChatMessage[]) ?? []);
    }
    const { data: vers } = await supabase.from('itinerary_versions').select('id, reason, created_at')
      .eq('trip_id', id).order('created_at', { ascending: false }).limit(20);
    setVersions((vers as Version[]) ?? []);
  }, [id, me]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  async function send(text?: string) {
    const message = (text ?? draft).trim();
    if (message.length < 2 || busy) return;
    setBusy(true); setError(null);
    try {
      await invoke({ action: 'chat', trip_id: id, message });
      setDraft('');
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Envoi impossible.');
    } finally {
      setBusy(false);
    }
  }

  async function apply(m: ChatMessage) {
    setBusy(true); setError(null);
    try {
      await invoke({ action: 'apply', message_id: m.id });
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Application impossible.');
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function reject(m: ChatMessage) {
    setBusy(true); setError(null);
    try {
      await invoke({ action: 'reject', message_id: m.id });
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Refus impossible.');
    } finally {
      setBusy(false);
    }
  }

  async function restore(v: Version) {
    const go = Platform.OS === 'web'
      ? window.confirm('Restaurer cette version ? L’état actuel sera gardé dans l’historique.')
      : await new Promise<boolean>((res) => Alert.alert('Restaurer cette version ?', 'L’état actuel sera gardé dans l’historique.', [
          { text: 'Annuler', style: 'cancel', onPress: () => res(false) },
          { text: 'Restaurer', onPress: () => res(true) },
        ]));
    if (!go) return;
    setBusy(true); setError(null);
    try {
      await invoke({ action: 'restore', version_id: v.id });
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Restauration impossible.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen header={<BackHeader title="Modifier avec l’assistant" fallback={`/trip/${id}`} />}>
      <Text style={type.small}>
        Décrivez le changement. L’assistant propose des modifications ciblées : rien n’est appliqué sans votre accord.
      </Text>

      {messages.length === 0 ? (
        <View style={{ marginTop: space.md }}>
          <EmptyState icon="chatbubbles-outline" title="Demandez un changement" text="Par exemple : « Change le restaurant du deuxième jour » ou « Ajoute le brunch recommandé par Sarah »." />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: space.sm }}>
            {SUGGESTIONS.map((s) => <Chip key={s} label={s} onPress={() => send(s)} />)}
          </View>
        </View>
      ) : null}

      <View style={{ gap: space.md, marginTop: space.md }}>
        {messages.map((m) => (
          <Card key={m.id}>
            <Text style={[type.small, { fontWeight: '700', marginBottom: 4 }]}>{m.role === 'user' ? 'Vous' : 'Assistant FriendTrip'}</Text>
            <Text style={type.body}>{m.content}</Text>
            {m.role === 'assistant' && m.proposal?.operations?.length ? (
              <View style={{ marginTop: space.sm, gap: 4 }}>
                <Text style={[type.small, { fontWeight: '700' }]}>Modifications proposées :</Text>
                {m.proposal.operations.map((o, i) => <Text key={i} style={type.small}>• {describeOp(o)}</Text>)}
                {m.proposal_status === 'proposed' ? (
                  <View style={{ flexDirection: 'row', gap: space.sm, marginTop: space.sm }}>
                    <Button label="Appliquer" small onPress={() => apply(m)} disabled={busy} />
                    <Button label="Refuser" variant="ghost" small onPress={() => reject(m)} disabled={busy} />
                  </View>
                ) : (
                  <Text style={[type.small, { marginTop: 4 }]}>{m.proposal_status === 'applied' ? 'Appliqué.' : 'Refusé.'}</Text>
                )}
              </View>
            ) : null}
          </Card>
        ))}
      </View>

      {error ? <ErrorText>{error}</ErrorText> : null}

      <View style={{ flexDirection: 'row', gap: space.sm, alignItems: 'flex-end', marginTop: space.md }}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          placeholder="Ex. : ajoute le rooftop recommandé…"
          accessibilityLabel="Votre demande de modification"
          multiline
          maxLength={1000}
          style={{ flex: 1, borderRadius: radius.lg, ...fieldShadow, paddingHorizontal: 12, paddingVertical: 10, color: colors.ink, backgroundColor: colors.card, minHeight: 44 }}
        />
        <Button label={busy ? '…' : 'Envoyer'} small onPress={() => send()} disabled={busy || draft.trim().length < 2} />
      </View>

      {versions.length ? (
        <View style={{ marginTop: space.xl, gap: space.sm }}>
          <Text style={type.label}>Historique des versions</Text>
          {versions.map((v) => (
            <View key={v.id} style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
              <Text style={[type.small, { flex: 1 }]}>
                {new Date(v.created_at).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · {v.reason ?? 'Version'}
              </Text>
              <Button label="Restaurer" variant="ghost" small onPress={() => restore(v)} disabled={busy} />
            </View>
          ))}
        </View>
      ) : null}
    </Screen>
  );
}
