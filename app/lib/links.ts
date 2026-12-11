import * as Linking from 'expo-linking';
import { Platform } from 'react-native';

/** Adresse publique de la version web (GitHub Pages). */
export const WEB_URL = 'https://victoriabouskila-creator.github.io/Triply';

/** Sous-dossier du site (« /Triply » sur GitHub Pages, vide en local). */
const BASE_PATH = process.env.EXPO_PUBLIC_BASE_PATH ?? '';

/** Adresse du site web actuellement ouvert, sous-dossier compris. */
function webOrigin() {
  return `${window.location.origin}${BASE_PATH}`;
}

/** Adresse vers laquelle renvoie l'e-mail de réinitialisation du mot de passe. */
export function resetRedirect() {
  return Platform.OS === 'web' && typeof window !== 'undefined'
    ? `${webOrigin()}/reset-password`
    : Linking.createURL('reset-password');
}

/** Lien public d'un profil (pour inviter un ami). Fonctionne une fois la version web en ligne. */
export function profileLink(username: string) {
  const base = Platform.OS === 'web' && typeof window !== 'undefined' ? webOrigin() : (process.env.EXPO_PUBLIC_WEB_URL ?? WEB_URL);
  return base ? `${base}/u/${username}` : `@${username}`;
}

/** Adresse du site (pour les liens de confirmation d'inscription). */
export function siteUrl() {
  if (Platform.OS === 'web' && typeof window !== 'undefined') return webOrigin();
  return process.env.EXPO_PUBLIC_WEB_URL ?? WEB_URL;
}
