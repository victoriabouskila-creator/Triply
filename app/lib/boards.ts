import { supabase } from './supabase';

// Tableaux façon Pinterest : « Mes idées » (tableau par défaut) + sous-tableaux (un seul niveau).
export interface Board {
  id: string;
  owner_id: string;
  name: string;
  parent_id: string | null;
  is_default: boolean;
  created_at: string;
}

export const IDEAS_NAME = 'Mes idées';

/** Renvoie le tableau « Mes idées » de l'utilisateur, et le crée s'il n'existe pas encore. */
export async function ensureIdeas(me: string): Promise<Board> {
  const { data } = await supabase.from('boards').select('*').eq('owner_id', me).eq('is_default', true).maybeSingle();
  if (data) return data as Board;
  const created = await supabase.from('boards')
    .insert({ owner_id: me, name: IDEAS_NAME, is_default: true }).select('*').single();
  if (created.data) return created.data as Board;
  // Course possible avec un second onglet : on relit le tableau créé entre-temps.
  const again = await supabase.from('boards').select('*').eq('owner_id', me).eq('is_default', true).single();
  return again.data as Board;
}

export async function listMyBoards(me: string): Promise<Board[]> {
  const { data } = await supabase.from('boards').select('*').eq('owner_id', me).order('created_at', { ascending: true });
  return (data as Board[]) ?? [];
}

export async function createBoard(me: string, name: string, parentId: string | null): R<Board> {
  const { data, error } = await supabase.from('boards')
    .insert({ owner_id: me, name: name.trim().slice(0, 80), parent_id: parentId }).select('*').single();
  return { data: data as Board | null, error: error ? error.message : null };
}

export async function renameBoard(id: string, name: string): R<null> {
  const { error } = await supabase.from('boards').update({ name: name.trim().slice(0, 80) }).eq('id', id);
  return { data: null, error: error ? error.message : null };
}

export async function deleteBoard(id: string): R<null> {
  const { error } = await supabase.from('boards').delete().eq('id', id);
  return { data: null, error: error ? error.message : null };
}

/** Identifiants des voyages rangés dans le tableau. */
export async function boardTripIds(boardId: string): Promise<string[]> {
  const { data } = await supabase.from('board_items').select('trip_id').eq('board_id', boardId).order('position');
  return ((data ?? []) as { trip_id: string }[]).map((r) => r.trip_id);
}

export async function addTripToBoard(boardId: string, tripId: string): R<null> {
  const { error } = await supabase.from('board_items').insert({ board_id: boardId, trip_id: tripId });
  // Déjà présent : ce n'est pas une erreur pour l'utilisateur.
  if (error && error.code === '23505') return { data: null, error: null };
  return { data: null, error: error ? error.message : null };
}

export async function removeTripFromBoard(boardId: string, tripId: string): R<null> {
  const { error } = await supabase.from('board_items').delete().eq('board_id', boardId).eq('trip_id', tripId);
  return { data: null, error: error ? error.message : null };
}

type R<T> = Promise<{ data: T | null; error: string | null }>;
