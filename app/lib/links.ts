import * as Linking from 'expo-linking';
import { Platform } from 'react-native';

/** Adresse vers laquelle renvoie l'e-mail de réinitialisation du mot de passe. */
export function resetRedirect() {
  return Platform.OS === 'web' && typeof window !== 'undefined'
    ? `${window.location.origin}/reset-password`
    : Linking.createURL('reset-password');
}

/** Lien public d'un profil (pour inviter un ami). Fonctionne une fois la version web en ligne. */
export function profileLink(username: string) {
  const base = Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.origin : (process.env.EXPO_PUBLIC_WEB_URL ?? '');
  return base ? `${base}/u/${username}` : `@${username}`;
}
