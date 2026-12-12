import { decode } from 'base64-arraybuffer';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';
import { preparePostPhoto } from './posts';
import { supabase } from './supabase';
import { PROFILE_FIELDS, type Profile } from './types';

// Stories : vidéo (30 s max) ou photo de vacances, avec le lieu, visibles 24 h par les amis (ou tout le monde).
// Les fichiers sont privés : on les lit par des liens signés d'une heure.

export const STORY_MAX_SECONDS = 30;
export const STORY_MAX_BYTES = 50 * 1024 * 1024; // limite d'un fichier sur l'offre gratuite Supabase
export const PHOTO_SECONDS = 6;

export interface Story {
  id: string; author_id: string; media_path: string; media_type: 'video' | 'photo';
  duration_s: number | null; width: number | null; height: number | null;
  caption: string | null; place_name: string | null; place_address: string | null; country_code: string | null;
  trip_id: string | null; visibility: 'friends' | 'public'; created_at: string; expires_at: string;
}
/** firstUnseen : où reprendre la lecture (première story pas encore vue, sinon la première). */
export interface StoryGroup { author: Pick<Profile, 'id' | 'display_name' | 'avatar_path'>; stories: Story[]; unseen: boolean; firstUnseen: number }

export interface PickedMedia { uri: string; type: 'video' | 'photo'; width: number; height: number; duration: number | null; mime: string | null; size: number | null }

export class StoryError extends Error {}

/** Choisir une vidéo ou une photo dans la galerie, ou filmer. */
export async function pickStoryMedia(source: 'library' | 'camera'): Promise<PickedMedia | null> {
  const perm = source === 'camera' ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) throw new StoryError('Autorisation refusée. Vous pouvez l’activer dans les réglages du téléphone.');
  const opts: ImagePicker.ImagePickerOptions = {
    mediaTypes: ['videos', 'images'],
    allowsEditing: Platform.OS === 'ios', // sur iPhone : découper la vidéo à 30 s
    videoMaxDuration: STORY_MAX_SECONDS,
    videoQuality: ImagePicker.UIImagePickerControllerQualityType.Medium, // fichier plus léger (iPhone)
    quality: 1,
  };
  const res = source === 'camera' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
  if (res.canceled || !res.assets?.[0]) return null;
  const a = res.assets[0];
  const type = a.type === 'video' ? 'video' : 'photo';
  const duration = a.duration ? a.duration / 1000 : null;
  if (type === 'video' && duration && duration > STORY_MAX_SECONDS + 1) {
    throw new StoryError(`Vidéo trop longue : ${STORY_MAX_SECONDS} secondes maximum. Raccourcissez-la dans Photos, puis réessayez.`);
  }
  if (type === 'video' && a.fileSize && a.fileSize > STORY_MAX_BYTES) {
    throw new StoryError('Vidéo trop lourde (50 Mo maximum). Choisissez une vidéo plus courte.');
  }
  return { uri: a.uri, type, width: a.width, height: a.height, duration, mime: a.mimeType ?? null, size: a.fileSize ?? null };
}

async function readBytes(uri: string): Promise<ArrayBuffer> {
  if (Platform.OS === 'web') return (await fetch(uri)).arrayBuffer();
  const { File } = await import('expo-file-system');
  return new File(uri).arrayBuffer();
}

/** Publie une story : envoi du fichier, puis enregistrement. En cas d'échec, le fichier est retiré. */
export async function publishStory(me: string, media: PickedMedia, info: {
  caption: string; placeName: string; placeAddress: string | null; countryCode: string | null; tripId: string | null; visibility: 'friends' | 'public';
}): Promise<void> {
  const rand = Math.random().toString(36).slice(2, 8);
  let path: string; let body: ArrayBuffer; let contentType: string; let width = media.width; let height = media.height;
  if (media.type === 'photo') {
    const p = await preparePostPhoto(media.uri);
    body = decode(p.base64); contentType = 'image/jpeg'; width = p.width; height = p.height;
    path = `${me}/${Date.now()}-${rand}.jpg`;
  } else {
    const mov = (media.mime ?? '').includes('quicktime') || /\.mov$/i.test(media.uri);
    contentType = mov ? 'video/quicktime' : 'video/mp4';
    path = `${me}/${Date.now()}-${rand}.${mov ? 'mov' : 'mp4'}`;
    body = await readBytes(media.uri);
    if (body.byteLength > STORY_MAX_BYTES) throw new StoryError('Vidéo trop lourde (50 Mo maximum).');
  }
  const { error: ue } = await supabase.storage.from('stories').upload(path, body, { contentType, upsert: false });
  if (ue) throw new StoryError(`Envoi impossible : ${ue.message}`);
  const { error } = await supabase.from('stories').insert({
    author_id: me, media_path: path, media_type: media.type,
    duration_s: media.type === 'video' ? Math.min(STORY_MAX_SECONDS + 1, Math.max(1, media.duration ?? STORY_MAX_SECONDS)) : null,
    width, height, caption: info.caption.trim() || null,
    place_name: info.placeName.trim() || null, place_address: info.placeAddress, country_code: info.countryCode,
    trip_id: info.tripId, visibility: info.visibility,
  });
  if (error) {
    await supabase.storage.from('stories').remove([path]);
    throw new StoryError(error.message);
  }
}

/** Stories actives visibles par moi, regroupées par auteur (moi d'abord, puis non vues, puis vues). */
export async function listStoryGroups(me: string): Promise<StoryGroup[]> {
  const { data } = await supabase.from('stories').select('*').gt('expires_at', new Date().toISOString()).order('created_at').limit(300);
  const stories = (data ?? []) as Story[];
  if (!stories.length) return [];
  const authorIds = [...new Set(stories.map((s) => s.author_id))];
  const [{ data: profs }, { data: views }] = await Promise.all([
    supabase.from('profiles').select(PROFILE_FIELDS).in('id', authorIds),
    supabase.from('story_views').select('story_id').eq('viewer_id', me).in('story_id', stories.map((s) => s.id)),
  ]);
  const seen = new Set((views ?? []).map((v) => v.story_id));
  const byId = new Map(((profs ?? []) as Profile[]).map((p) => [p.id, p]));
  const groups: StoryGroup[] = authorIds.flatMap((id) => {
    const p = byId.get(id);
    if (!p) return [];
    const list = stories.filter((s) => s.author_id === id);
    const fu = id === me ? -1 : list.findIndex((s) => !seen.has(s.id));
    return [{ author: { id: p.id, display_name: p.display_name, avatar_path: p.avatar_path }, stories: list, unseen: fu >= 0, firstUnseen: Math.max(0, fu) }];
  });
  const last = (g: StoryGroup) => g.stories[g.stories.length - 1].created_at;
  return groups.sort((a, b) => (a.author.id === me ? -1 : b.author.id === me ? 1 : Number(b.unseen) - Number(a.unseen) || (last(a) < last(b) ? 1 : -1)));
}

export async function storyUrls(paths: string[]): Promise<Record<string, string>> {
  if (!paths.length) return {};
  const { data } = await supabase.storage.from('stories').createSignedUrls(paths, 3600);
  return Object.fromEntries((data ?? []).filter((d) => d.signedUrl && d.path).map((d) => [d.path as string, d.signedUrl as string]));
}

export async function markStorySeen(storyId: string, me: string) {
  await supabase.from('story_views').upsert({ story_id: storyId, viewer_id: me }, { onConflict: 'story_id,viewer_id', ignoreDuplicates: true });
}

export async function storyViewers(storyId: string): Promise<{ id: string; display_name: string; avatar_path: string | null }[]> {
  const { data } = await supabase.from('story_views').select('viewer:profiles(id, display_name, avatar_path)').eq('story_id', storyId).order('viewed_at', { ascending: false });
  return ((data ?? []) as unknown as { viewer: { id: string; display_name: string; avatar_path: string | null } | null }[]).flatMap((r) => (r.viewer ? [r.viewer] : []));
}

export async function deleteStory(s: Story) {
  await supabase.storage.from('stories').remove([s.media_path]);
  await supabase.from('stories').delete().eq('id', s.id);
}

/** Ménage : mes stories expirées (fichiers puis lignes), pour ne pas remplir le stockage. */
export async function cleanupMyExpiredStories(me: string) {
  const { data } = await supabase.from('stories').select('id, media_path').eq('author_id', me).lt('expires_at', new Date().toISOString()).limit(50);
  if (!data?.length) return;
  await supabase.storage.from('stories').remove(data.map((d) => d.media_path));
  await supabase.from('stories').delete().in('id', data.map((d) => d.id));
}

export function timeAgo(iso: string) {
  const min = Math.max(1, Math.round((Date.now() - Date.parse(iso)) / 60000));
  return min < 60 ? `il y a ${min} min` : `il y a ${Math.round(min / 60)} h`;
}
