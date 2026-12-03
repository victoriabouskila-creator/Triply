// Messagerie privée entre amis (tables dm_threads / dm_messages).
// Les règles de la base garantissent : seuls les deux participants lisent, seuls des amis non bloqués écrivent.
import { PERSON, type Person } from './social';
import { supabase } from './supabase';

export const MAX_MESSAGE = 2000;

export interface DmMessage {
  id: string;
  thread_id: string;
  sender_id: string;
  body: string | null;
  post_id: string | null;
  created_at: string;
}

export interface Thread {
  id: string;
  other: Person;
  last_message_at: string;
  last: DmMessage | null;
  unread: boolean;
}

export interface SharedPost { id: string; body: string; author: { display_name: string } | null }

/** Ouvre (ou retrouve) la conversation avec un ami. */
export async function startDm(other: string): Promise<string> {
  const { data, error } = await supabase.rpc('start_dm', { other });
  if (error) throw new Error(/amis/i.test(error.message) ? 'Vous devez être amis pour vous écrire.' : 'Conversation impossible.');
  return data as string;
}

/** Conversations de l'utilisateur, la plus récente en premier. */
export async function listThreads(me: string): Promise<Thread[]> {
  const { data } = await supabase.from('dm_threads')
    .select(`id, user_a, user_b, last_message_at, a_read_at, b_read_at, a:profiles!dm_threads_user_a_fkey(${PERSON}), b:profiles!dm_threads_user_b_fkey(${PERSON})`)
    .order('last_message_at', { ascending: false }).limit(100);
  const rows = (data ?? []) as any[];
  if (!rows.length) return [];
  const { data: msgs } = await supabase.from('dm_messages')
    .select('id, thread_id, sender_id, body, post_id, created_at')
    .in('thread_id', rows.map((r) => r.id)).order('created_at', { ascending: false }).limit(400);
  const lastByThread = new Map<string, DmMessage>();
  for (const m of (msgs ?? []) as DmMessage[]) if (!lastByThread.has(m.thread_id)) lastByThread.set(m.thread_id, m);
  return rows
    .map((r) => {
      const iAmA = r.user_a === me;
      const readAt = iAmA ? r.a_read_at : r.b_read_at;
      const last = lastByThread.get(r.id) ?? null;
      return {
        id: r.id, other: iAmA ? r.b : r.a, last_message_at: r.last_message_at, last,
        unread: !!last && last.sender_id !== me && (!readAt || last.created_at > readAt),
      };
    })
    .filter((t) => t.other && t.last);
}

export async function loadThread(id: string, me: string): Promise<{ other: Person | null; messages: DmMessage[] }> {
  const [{ data: t }, { data: msgs }] = await Promise.all([
    supabase.from('dm_threads').select(`user_a, a:profiles!dm_threads_user_a_fkey(${PERSON}), b:profiles!dm_threads_user_b_fkey(${PERSON})`).eq('id', id).maybeSingle(),
    supabase.from('dm_messages').select('id, thread_id, sender_id, body, post_id, created_at').eq('thread_id', id).order('created_at').limit(500),
  ]);
  const row = t as any;
  return { other: row ? (row.user_a === me ? row.b : row.a) : null, messages: (msgs ?? []) as DmMessage[] };
}

export async function sendMessage(threadId: string, me: string, body: string, postId?: string | null) {
  const text = body.trim().slice(0, MAX_MESSAGE);
  const { data, error } = await supabase.from('dm_messages')
    .insert({ thread_id: threadId, sender_id: me, body: text || null, post_id: postId ?? null })
    .select('id, thread_id, sender_id, body, post_id, created_at').single();
  if (error) throw new Error('Message non envoyé. Vérifiez que vous êtes toujours amis, puis réessayez.');
  return data as DmMessage;
}

export async function markRead(threadId: string) {
  await supabase.rpc('mark_dm_read', { t: threadId });
}

export async function unreadCount(): Promise<number> {
  const { data } = await supabase.rpc('unread_dm_count');
  return typeof data === 'number' ? data : 0;
}

/** Aperçu des publications citées dans une conversation (seulement celles que l'utilisateur a le droit de voir). */
export async function sharedPosts(ids: string[]): Promise<Map<string, SharedPost>> {
  const uniq = [...new Set(ids)];
  if (!uniq.length) return new Map();
  const { data } = await supabase.from('posts').select('id, body, author:profiles!posts_author_id_fkey(display_name)').in('id', uniq);
  return new Map(((data ?? []) as any[]).map((p) => [p.id, p as SharedPost]));
}

/** Nouveaux messages en direct dans une conversation. Renvoie la fonction pour arrêter l'écoute. */
export function subscribeThread(threadId: string, onMessage: (m: DmMessage) => void) {
  const channel = supabase.channel(`dm-${threadId}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'dm_messages', filter: `thread_id=eq.${threadId}` },
      (payload) => onMessage(payload.new as DmMessage))
    .subscribe();
  return () => { supabase.removeChannel(channel); };
}
