import { decode } from 'base64-arraybuffer';
import * as ImageManipulator from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { supabase } from './supabase';

const MAX_INPUT_BYTES = 15 * 1024 * 1024; // refus au-delà de 15 Mo avant compression
const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp'];

export type PickSource = 'library' | 'camera';

export class PhotoError extends Error {}

/**
 * Choisit une photo (galerie, fichiers ou appareil photo), la recadre en carré
 * (zoom + repositionnement par le sélecteur natif ; affichage en cercle),
 * la redimensionne et la compresse en JPEG.
 */
export async function pickPhoto(source: PickSource): Promise<{ uri: string; width: number; height: number } | null> {
  const perm = source === 'camera'
    ? await ImagePicker.requestCameraPermissionsAsync()
    : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) throw new PhotoError('Autorisation refusée. Vous pouvez l’activer dans les réglages du téléphone.');

  // Pas de recadrage natif : la photo reste intacte, l'utilisateur la cadre lui-même.
  const opts: ImagePicker.ImagePickerOptions = {
    mediaTypes: ['images'],
    allowsEditing: false,
    quality: 1,
  };
  const res = source === 'camera'
    ? await ImagePicker.launchCameraAsync(opts)
    : await ImagePicker.launchImageLibraryAsync(opts);
  if (res.canceled || !res.assets?.[0]) return null;

  const asset = res.assets[0];
  if (asset.mimeType && !ACCEPTED.includes(asset.mimeType)) {
    throw new PhotoError('Format non pris en charge. Utilisez JPG, PNG ou WebP.');
  }
  if (asset.fileSize && asset.fileSize > MAX_INPUT_BYTES) {
    throw new PhotoError('Photo trop lourde (15 Mo maximum).');
  }

  return { uri: asset.uri, width: asset.width, height: asset.height };
}

/** Découpe le carré choisi par l'utilisateur, redimensionne et compresse en JPEG. */
export async function cropToSquare(
  photo: { uri: string },
  crop: { originX: number; originY: number; side: number },
  size = 512,
): Promise<{ uri: string; base64: string }> {
  const out = await ImageManipulator.manipulateAsync(
    photo.uri,
    [{ crop: { originX: crop.originX, originY: crop.originY, width: crop.side, height: crop.side } }, { resize: { width: size, height: size } }],
    { compress: 0.82, format: ImageManipulator.SaveFormat.JPEG, base64: true },
  );
  if (!out.base64) throw new PhotoError('Impossible de préparer la photo.');
  return { uri: out.uri, base64: out.base64 };
}

/** Envoie la nouvelle photo de profil et met à jour le profil. */
export async function uploadAvatar(userId: string, base64: string, previousPath: string | null): Promise<string> {
  const path = `${userId}/${Date.now()}.jpg`;
  const { error } = await supabase.storage.from('avatars').upload(path, decode(base64), {
    contentType: 'image/jpeg',
    upsert: false,
  });
  if (error) throw new PhotoError('Envoi impossible : ' + error.message);

  const { error: e2 } = await supabase.from('profiles').update({ avatar_path: path }).eq('id', userId);
  if (e2) {
    await supabase.storage.from('avatars').remove([path]);
    throw new PhotoError('Enregistrement impossible : ' + e2.message);
  }
  if (previousPath && !previousPath.startsWith('perso:')) await supabase.storage.from('avatars').remove([previousPath]);
  return path;
}

export async function removeAvatar(userId: string, path: string | null): Promise<void> {
  const { error } = await supabase.from('profiles').update({ avatar_path: null }).eq('id', userId);
  if (error) throw new PhotoError(error.message);
  if (path && !path.startsWith('perso:')) await supabase.storage.from('avatars').remove([path]);
}

export function avatarUrl(path: string | null | undefined): string | null {
  if (!path || path.startsWith('perso:')) return null;
  return supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl;
}

/** Choisit un personnage FriendTrip comme photo de profil (l'ancienne photo envoyée est supprimée). */
export async function setCharacterAvatar(userId: string, path: string, previousPath: string | null): Promise<void> {
  const { error } = await supabase.from('profiles').update({ avatar_path: path }).eq('id', userId);
  if (error) throw new PhotoError(error.message);
  if (previousPath && !previousPath.startsWith('perso:')) await supabase.storage.from('avatars').remove([previousPath]);
}
