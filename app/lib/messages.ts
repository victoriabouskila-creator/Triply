// Messagerie privée entre amis (tables dm_threads / dm_messages).
// Les règles de la base garantissent : seuls les deux participants lisent, seuls des amis non bloqués écrivent.
import { decode } from 'base64-arraybuffer';
import { preparePostPhoto } from './posts';
import { PERSON, type Person } from './social';
import { supabase } from './supabase';

export const MAX_MESSAGE = 2000;

export interface DmMessage {
  id: string;
  thread_id: string;
  sender_id: string;
  body: string | null;
  post_id: string | null;
  story_id: string | null;
  photo_path: string | null;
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
    .select('id, thread_id, sender_id, body, post_id, story_id, photo_path, created_at')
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

export async function loadThread(id: string, me: string): Promise<{ other: Person | null; messages: DmMessage[]; otherReadAt: string | null }> {
  const [{ data: t }, { data: msgs }] = await Promise.all([
    supabase.from('dm_threads').select(`user_a, a_read_at, b_read_at, a:profiles!dm_threads_user_a_fkey(${PERSON}), b:profiles!dm_threads_user_b_fkey(${PERSON})`).eq('id', id).maybeSingle(),
    supabase.from('dm_messages').select('id, thread_id, sender_id, body, post_id, story_id, photo_path, created_at').eq('thread_id', id).order('created_at').limit(500),
  ]);
  const row = t as any;
  return {
    other: row ? (row.user_a === me ? row.b : row.a) : null,
    messages: (msgs ?? []) as DmMessage[],
    otherReadAt: row ? (row.user_a === me ? row.b_read_at : row.a_read_at) : null,
  };
}

/** Quand l'autre personne lit la conversation : renvoie sa nouvelle date de lecture. */
export function subscribeReads(threadId: string, me: string, onRead: (otherReadAt: string | null) => void) {
  const channel = supabase.channel(`dm-read-${threadId}`)
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'dm_threads', filter: `id=eq.${threadId}` },
      (payload) => {
        const r = payload.new as { user_a: string; a_read_at: string | null; b_read_at: string | null };
        onRead(r.user_a === me ? r.b_read_at : r.a_read_at);
      })
    .subscribe();
  return () => { supabase.removeChannel(channel); };
}

export async function sendMessage(threadId: string, me: string, body: string, postId?: string | null, photoPath?: string | null, storyId?: string | null) {
  const text = body.trim().slice(0, MAX_MESSAGE);
  const { data, error } = await supabase.from('dm_messages')
    .insert({ thread_id: threadId, sender_id: me, body: text || null, post_id: postId ?? null, story_id: storyId ?? null, photo_path: photoPath ?? null })
    .select('id, thread_id, sender_id, body, post_id, story_id, photo_path, created_at').single();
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

/** Compresse et envoie une photo dans l'espace privé de la conversation. Renvoie son chemin. */
export async function uploadDmPhoto(threadId: string, uri: string): Promise<string> {
  const p = await preparePostPhoto(uri);
  const path = `${threadId}/${Date.now()}-${Math.random().toString(36).slice(2, 10)}.jpg`;
  const { error } = await supabase.storage.from('dm-photos').upload(path, decode(p.base64), { contentType: 'image/jpeg', upsert: false });
  if (error) throw new Error('La photo n’a pas pu être envoyée. Réessayez.');
  return path;
}

/** Liens temporaires (1 h) vers les photos d'une conversation ; seuls les participants y ont droit. */
export async function dmPhotoUrls(paths: string[]): Promise<Map<string, string>> {
  const uniq = [...new Set(paths)];
  if (!uniq.length) return new Map();
  const { data } = await supabase.storage.from('dm-photos').createSignedUrls(uniq, 3600);
  return new Map((data ?? []).filter((d) => d.signedUrl && d.path).map((d) => [d.path as string, d.signedUrl as string]));
}
