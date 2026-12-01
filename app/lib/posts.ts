import { decode } from 'base64-arraybuffer';
import * as ImageManipulator from 'expo-image-manipulator';
import { supabase } from './supabase';
import type { Visibility } from './types';

export const MAX_POST_PHOTOS = 5;
export const MAX_POST_BODY = 10000;
export const MAX_COMMENT = 2000;

export interface PostPhoto {
  id: string;
  path: string;
  position: number;
  width: number | null;
  height: number | null;
}

export interface Post {
  id: string;
  author_id: string;
  trip_id: string | null;
  body: string;
  visibility: Visibility;
  created_at: string;
  post_photos: PostPhoto[];
  author: { id: string; username: string; display_name: string; avatar_path: string | null; is_creator?: boolean; updated_at: string } | null;
  trip: { id: string; title: string } | null;
  likes: { user_id: string }[];
  comments: { id: string }[];
}

export interface Comment {
  id: string;
  body: string;
  created_at: string;
  author: { id: string; username: string; display_name: string; avatar_path: string | null } | null;
}

export const POST_SELECT =
  'id, author_id, trip_id, body, visibility, created_at, ' +
  'likes(user_id), comments(id), ' +
  'post_photos(id, path, position, width, height), ' +
  'author:profiles!posts_author_id_fkey(id, username, display_name, avatar_path, is_creator, updated_at), ' +
  'trip:trips!posts_trip_id_fkey(id, title)';

/** Publications des autres utilisateurs, filtrées par la base selon les droits (RLS). */
export async function listFeedPosts(me: string): Promise<Post[]> {
  const { data, error } = await supabase
    .from('posts')
    .select(POST_SELECT)
    .neq('author_id', me)
    .order('created_at', { ascending: false })
    .limit(40);
  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown as Post[]).map((p) => ({
    ...p,
    post_photos: (p.post_photos ?? []).slice().sort((a, b) => a.position - b.position),
  }));
}

/** Compresse une photo de récit (1280 px de large maximum, JPEG). */
export async function preparePostPhoto(uri: string): Promise<{ base64: string; width: number; height: number }> {
  const out = await ImageManipulator.manipulateAsync(
    uri,
    [{ resize: { width: 1280 } }],
    { compress: 0.8, format: ImageManipulator.SaveFormat.JPEG, base64: true },
  );
  if (!out.base64) throw new Error('Impossible de préparer la photo.');
  return { base64: out.base64, width: out.width, height: out.height };
}

export interface PreparedPhoto { base64: string; width: number; height: number }

/**
 * Publie un récit. Le texte est enregistré d'abord, puis les photos.
 * En cas d'échec, tout ce qui a été créé est retiré.
 */
export async function createPost(input: {
  me: string; body: string; tripId: string | null; visibility: Visibility; photos: PreparedPhoto[];
}): Promise<string> {
  const { data, error } = await supabase
    .from('posts')
    .insert({ author_id: input.me, body: input.body, trip_id: input.tripId, visibility: input.visibility })
    .select('id')
    .single();
  if (error) throw new Error(error.message);
  const postId = data.id as string;

  const uploaded: string[] = [];
  try {
    for (let i = 0; i < input.photos.length; i++) {
      const p = input.photos[i];
      const path = `${postId}/${Date.now()}-${i}.jpg`;
      const up = await supabase.storage.from('post-photos').upload(path, decode(p.base64), { contentType: 'image/jpeg', upsert: false });
      if (up.error) throw new Error(up.error.message);
      uploaded.push(path);
      const { error: e } = await supabase.from('post_photos').insert({ post_id: postId, path, position: i, width: p.width, height: p.height });
      if (e) throw new Error(e.message);
    }
  } catch (e) {
    if (uploaded.length) await supabase.storage.from('post-photos').remove(uploaded);
    await supabase.from('posts').delete().eq('id', postId);
    throw e instanceof Error ? e : new Error('Publication impossible.');
  }
  return postId;
}

/** Supprime son propre récit et ses photos. */
export async function deletePost(post: Post): Promise<void> {
  const paths = post.post_photos.map((p) => p.path);
  if (paths.length) await supabase.storage.from('post-photos').remove(paths);
  const { error } = await supabase.from('posts').delete().eq('id', post.id);
  if (error) throw new Error(error.message);
}

/** Les photos de récits sont privées : on génère une adresse temporaire à l'affichage. */
export async function postPhotoUrl(path: string): Promise<string | null> {
  const { data } = await supabase.storage.from('post-photos').createSignedUrl(path, 3600);
  return data?.signedUrl ?? null;
}

/** Ajoute ou retire un « J'aime ». La base refuse si le récit n'est pas accessible. */
export async function setLike(postId: string, me: string, liked: boolean): Promise<void> {
  const q = liked
    ? supabase.from('likes').insert({ post_id: postId, user_id: me })
    : supabase.from('likes').delete().eq('post_id', postId).eq('user_id', me);
  const { error } = await q;
  if (error) throw new Error(error.message);
}

export async function listComments(postId: string): Promise<Comment[]> {
  const { data, error } = await supabase
    .from('comments')
    .select('id, body, created_at, author:profiles!comments_author_id_fkey(id, username, display_name, avatar_path)')
    .eq('post_id', postId)
    .order('created_at', { ascending: true })
    .limit(200);
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as Comment[];
}

export async function addComment(postId: string, me: string, body: string): Promise<Comment> {
  const { data, error } = await supabase
    .from('comments')
    .insert({ post_id: postId, author_id: me, body })
    .select('id, body, created_at, author:profiles!comments_author_id_fkey(id, username, display_name, avatar_path)')
    .single();
  if (error) throw new Error(error.message);
  return data as unknown as Comment;
}

export async function deleteComment(commentId: string): Promise<void> {
  const { error } = await supabase.from('comments').delete().eq('id', commentId);
  if (error) throw new Error(error.message);
}

/** Mes propres récits, du plus récent au plus ancien. */
export async function listMyPosts(me: string): Promise<Post[]> {
  const { data, error } = await supabase
    .from('posts')
    .select(POST_SELECT)
    .eq('author_id', me)
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown as Post[]).map((p) => ({
    ...p,
    post_photos: (p.post_photos ?? []).slice().sort((a, b) => a.position - b.position),
  }));
}

/** Met en forme le texte de l'auteur par l'IA. Le résultat reste un brouillon à relire. */
export async function formatPost(body: string): Promise<string> {
  const { data, error } = await supabase.functions.invoke('format-post', { body: { body } });
  if (error) {
    let msg = 'La mise en forme n’a pas pu être faite. Réessayez plus tard.';
    try { const j = await (error as { context?: { json?: () => Promise<{ error?: string }> } }).context?.json?.(); if (j?.error) msg = j.error; } catch { /* message par défaut */ }
    throw new Error(msg);
  }
  if (data?.error) throw new Error(data.error as string);
  return String(data?.text ?? '');
}
