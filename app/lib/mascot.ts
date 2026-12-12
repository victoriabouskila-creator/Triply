import type { ImageSourcePropType } from 'react-native';

/** Nom de la mascotte de FriendTrip (à changer ici si besoin, il est repris partout). */
export const MASCOT_NAME = 'Tripy';

/** Poses de la mascotte (le personnage corail au sac à dos). */
export const MASCOT = {
  salut: require('../assets/mascot/salut.png'),
  carte: require('../assets/mascot/carte.png'),
  montre: require('../assets/mascot/montre.png'),
  souvenir: require('../assets/mascot/souvenir.png'),
  marche: require('../assets/mascot/marche.png'),
  jumelles: require('../assets/mascot/jumelles.png'),
  photo: require('../assets/mascot/photo.png'),
  saute: require('../assets/mascot/saute.png'),
} satisfies Record<string, ImageSourcePropType>;
export type MascotPose = keyof typeof MASCOT;

/** Personnages proposés comme photo de profil. Stockés dans profiles.avatar_path sous la forme « perso:<clé> ». */
export const CHARACTERS = {
  corail: { label: 'Corail', image: require('../assets/mascot/corail.png'), bg: '#FFE6DF' },
  lagon: { label: 'Lagon', image: require('../assets/mascot/lagon.png'), bg: '#E3F7F6' },
  miel: { label: 'Miel', image: require('../assets/mascot/miel.png'), bg: '#FFF1D6' },
  salut: { label: 'Coucou', image: require('../assets/mascot/salut.png'), bg: '#FFF1D6' },
  jumelles: { label: 'Explorer', image: require('../assets/mascot/jumelles.png'), bg: '#E3F7F6' },
  photo: { label: 'Photo', image: require('../assets/mascot/photo.png'), bg: '#ECE6F7' },
  carte: { label: 'Aventurier', image: require('../assets/mascot/carte.png'), bg: '#E6F0FF' },
  saute: { label: 'Joyeux', image: require('../assets/mascot/saute.png'), bg: '#FFE6DF' },
} as const;
export type CharacterKey = keyof typeof CHARACTERS;

const PREFIX = 'perso:';
export function characterPath(key: CharacterKey) { return `${PREFIX}${key}`; }
/** Personnage choisi comme photo de profil, ou null si c'est une vraie photo (ou rien). */
export function characterOf(path: string | null | undefined) {
  if (!path?.startsWith(PREFIX)) return null;
  const key = path.slice(PREFIX.length) as CharacterKey;
  return CHARACTERS[key] ?? null;
}
export function isCharacterPath(path: string | null | undefined) { return !!path?.startsWith(PREFIX); }
