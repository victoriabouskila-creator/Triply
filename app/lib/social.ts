import { supabase } from './supabase';
import type { Profile } from './types';

export const PERSON = 'id, username, display_name, avatar_path, is_private, is_creator, updated_at';
export type Person = Pick<Profile, 'id' | 'username' | 'display_name' | 'avatar_path' | 'is_private' | 'is_creator' | 'updated_at'>;

export interface Counts { friends: number; followers: number; following: number; trips: number }

export async function profileCounts(id: string): Promise<Counts> {
  const { data } = await supabase.rpc('profile_counts', { target: id });
  return (data as Counts) ?? { friends: 0, followers: 0, following: 0, trips: 0 };
}

/** Mes amis (demandes acceptées, dans les deux sens). */
export async function myFriends(me: string): Promise<Person[]> {
  const { data } = await supabase.from('friendships')
    .select(`requester_id, addressee_id, requester:profiles!friendships_requester_id_fkey(${PERSON}), addressee:profiles!friendships_addressee_id_fkey(${PERSON})`)
    .eq('status', 'accepted');
  return ((data ?? []) as any[]).map((r) => (r.requester_id === me ? r.addressee : r.requester)).filter(Boolean);
}

export async function myFollowers(me: string): Promise<Person[]> {
  const { data } = await supabase.from('follows').select(`follower:profiles!follows_follower_id_fkey(${PERSON})`).eq('followee_id', me).eq('status', 'accepted');
  return ((data ?? []) as any[]).map((r) => r.follower).filter(Boolean);
}

export async function myFollowing(me: string): Promise<Person[]> {
  const { data } = await supabase.from('follows').select(`followee:profiles!follows_followee_id_fkey(${PERSON})`).eq('follower_id', me).eq('status', 'accepted');
  return ((data ?? []) as any[]).map((r) => r.followee).filter(Boolean);
}

export interface Request { person: Person; created_at: string }
export async function friendRequests(me: string): Promise<{ received: Request[]; sent: Request[] }> {
  const { data } = await supabase.from('friendships')
    .select(`requester_id, addressee_id, created_at, requester:profiles!friendships_requester_id_fkey(${PERSON}), addressee:profiles!friendships_addressee_id_fkey(${PERSON})`)
    .eq('status', 'pending').order('created_at', { ascending: false });
  const rows = (data ?? []) as any[];
  return {
    received: rows.filter((r) => r.addressee_id === me && r.requester).map((r) => ({ person: r.requester, created_at: r.created_at })),
    sent: rows.filter((r) => r.requester_id === me && r.addressee).map((r) => ({ person: r.addressee, created_at: r.created_at })),
  };
}

/** Demandes d'abonnement en attente (profil privé). */
export async function followRequests(me: string): Promise<Person[]> {
  const { data } = await supabase.from('follows').select(`follower:profiles!follows_follower_id_fkey(${PERSON})`).eq('followee_id', me).eq('status', 'pending');
  return ((data ?? []) as any[]).map((r) => r.follower).filter(Boolean);
}

type R = Promise<{ error: { message: string } | null }>;
export const social = {
  addFriend: (me: string, other: string): R => supabase.from('friendships').insert({ requester_id: me, addressee_id: other }) as any,
  accept: (me: string, other: string): R => supabase.from('friendships').update({ status: 'accepted' }).eq('requester_id', other).eq('addressee_id', me) as any,
  refuse: (me: string, other: string): R => supabase.from('friendships').delete().eq('requester_id', other).eq('addressee_id', me) as any,
  cancel: (me: string, other: string): R => supabase.from('friendships').delete().eq('requester_id', me).eq('addressee_id', other) as any,
  unfriend: (me: string, other: string): R => supabase.from('friendships').delete()
    .or(`and(requester_id.eq.${me},addressee_id.eq.${other}),and(requester_id.eq.${other},addressee_id.eq.${me})`) as any,
  follow: (me: string, other: string): R => supabase.from('follows').insert({ follower_id: me, followee_id: other }) as any,
  unfollow: (me: string, other: string): R => supabase.from('follows').delete().eq('follower_id', me).eq('followee_id', other) as any,
  acceptFollower: (me: string, other: string): R => supabase.from('follows').update({ status: 'accepted' }).eq('follower_id', other).eq('followee_id', me) as any,
  removeFollower: (me: string, other: string): R => supabase.from('follows').delete().eq('follower_id', other).eq('followee_id', me) as any,
  block: (me: string, other: string): R => supabase.from('blocks').insert({ blocker_id: me, blocked_id: other }) as any,
  unblock: (me: string, other: string): R => supabase.from('blocks').delete().eq('blocker_id', me).eq('blocked_id', other) as any,
  report: (me: string, other: string, reason: string): R => supabase.from('reports').insert({ reporter_id: me, target_type: 'profile', target_id: other, reason }) as any,
};

/** Nombre de choses qui attendent l'utilisateur (demandes d'ami + d'abonnement). */
export async function pendingCount(me: string): Promise<number> {
  const [a, b] = await Promise.all([
    supabase.from('friendships').select('requester_id', { count: 'exact', head: true }).eq('status', 'pending').eq('addressee_id', me),
    supabase.from('follows').select('follower_id', { count: 'exact', head: true }).eq('status', 'pending').eq('followee_id', me),
  ]);
  return (a.count ?? 0) + (b.count ?? 0);
}
