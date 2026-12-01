// Illustrations de destinations (générées depuis les maquettes validées).
// Elles remplacent les photos tant qu'aucune banque d'images n'est branchée.
// Les photos personnelles des voyageurs restent prioritaires.

import type { ImageSourcePropType } from 'react-native';

export type SceneKey = 'paris' | 'newyork' | 'rome' | 'bali' | 'london' | 'tokyo' | 'lisbon' | 'hongkong' | 'bangkok' | 'macau' | 'egypt' | 'costarica' | 'canada' | 'greece' | 'rio' | 'nice' | 'losangeles' | 'barcelona' | 'miami' | 'marrakech' | 'beach' | 'food' | 'hotel' | 'shop' | 'museum';

// Illustrations aquarelle couleur (fichiers dans app/assets/scenes).
const PHOTO = {
  paris: require('../assets/scenes/paris.jpg'),
  newyork: require('../assets/scenes/newyork.jpg'),
  rome: require('../assets/scenes/rome.jpg'),
  bali: require('../assets/scenes/bali.jpg'),
  london: require('../assets/scenes/london.jpg'),
  tokyo: require('../assets/scenes/tokyo.jpg'),
  lisbon: require('../assets/scenes/lisbon.jpg'),
  hongkong: require('../assets/scenes/hongkong.jpg'),
  bangkok: require('../assets/scenes/bangkok.jpg'),
  macau: require('../assets/scenes/macau.jpg'),
  egypt: require('../assets/scenes/egypt.jpg'),
  costarica: require('../assets/scenes/costarica.jpg'),
  canada: require('../assets/scenes/canada.jpg'),
  greece: require('../assets/scenes/greece.jpg'),
  rio: require('../assets/scenes/rio.jpg'),
  nice: require('../assets/scenes/nice.jpg'),
  losangeles: require('../assets/scenes/losangeles.jpg'),
  barcelona: require('../assets/scenes/barcelona.jpg'),
  miami: require('../assets/scenes/miami.jpg'),
  marrakech: require('../assets/scenes/marrakech.jpg'),
} as const;

export const SCENES: Record<SceneKey, { label: string; sky: [string, string]; svg?: string; image?: ImageSourcePropType }> = {
  paris: { label: "Tour Eiffel, Paris", sky: ["#F9B89A", "#FCE3CF"], image: PHOTO.paris },
  newyork: { label: "Manhattan, New York", sky: ["#3A4D8F", "#F59E6B"], image: PHOTO.newyork },
  rome: { label: "Colisée, Rome", sky: ["#F7B267", "#FDE7C2"], image: PHOTO.rome },
  bali: { label: "Rizières, Bali", sky: ["#BFE3E0", "#EAF6E6"], image: PHOTO.bali },
  london: { label: "Tower Bridge, Londres", sky: ["#9DB0C9", "#DCE4EE"], image: PHOTO.london },
  tokyo: { label: "Mont Fuji, Japon", sky: ["#F6B6C8", "#FDE6EC"], image: PHOTO.tokyo },
  lisbon: { label: "Alfama, Lisbonne", sky: ["#8EC9F0", "#E3F3FC"], image: PHOTO.lisbon },
  beach: { label: "Plage", sky: ["#8ED8F0", "#E4F7FC"], svg: "<svg viewBox=\"0 0 400 300\" xmlns=\"http://www.w3.org/2000/svg\"><circle cx=\"300\" cy=\"70\" r=\"30\" fill=\"#FFF3C4\"/> <rect x=\"0\" y=\"150\" width=\"400\" height=\"80\" fill=\"#2BB3B1\"/> <path d=\"M0 176 C60 170 120 182 200 174 S340 170 400 178 V190 H0 Z\" fill=\"#7FD6D2\" fill-opacity=\".7\"/> <path d=\"M0 220 C120 206 260 230 400 212 V300 H0 Z\" fill=\"#F4D9A6\"/> <path d=\"M90 270 L118 192\" stroke=\"#5A4632\" stroke-width=\"4\"/> <path d=\"M70 196 C90 170 140 170 166 192 Z\" fill=\"#F2542D\"/></svg>" },
  food: { label: "Restaurant", sky: ["#8B5E3C", "#8B5E3C"], svg: "<svg viewBox=\"0 0 400 300\" xmlns=\"http://www.w3.org/2000/svg\"><rect x=\"0\" y=\"0\" width=\"400\" height=\"300\" fill=\"#8B5E3C\"/> <circle cx=\"150\" cy=\"150\" r=\"96\" fill=\"#F7F2EA\"/><circle cx=\"150\" cy=\"150\" r=\"70\" fill=\"#F1C27D\"/> <circle cx=\"128\" cy=\"134\" r=\"12\" fill=\"#C0392B\"/><circle cx=\"170\" cy=\"160\" r=\"12\" fill=\"#C0392B\"/><circle cx=\"140\" cy=\"176\" r=\"9\" fill=\"#5D8C3A\"/><circle cx=\"174\" cy=\"126\" r=\"9\" fill=\"#5D8C3A\"/> <circle cx=\"320\" cy=\"90\" r=\"44\" fill=\"#F7F2EA\"/><circle cx=\"320\" cy=\"90\" r=\"30\" fill=\"#6B3E26\"/> <circle cx=\"320\" cy=\"230\" r=\"40\" fill=\"#F7F2EA\"/><circle cx=\"320\" cy=\"230\" r=\"26\" fill=\"#E8A87C\"/></svg>" },
  hotel: { label: "Hôtel", sky: ["#E9DCC9", "#E9DCC9"], svg: "<svg viewBox=\"0 0 400 300\" xmlns=\"http://www.w3.org/2000/svg\"><rect x=\"0\" y=\"0\" width=\"400\" height=\"300\" fill=\"#E9DCC9\"/> <rect x=\"110\" y=\"40\" width=\"180\" height=\"200\" fill=\"#F7F1E8\"/> <g fill=\"#8FB6C9\"><rect x=\"128\" y=\"60\" width=\"30\" height=\"34\"/><rect x=\"185\" y=\"60\" width=\"30\" height=\"34\"/><rect x=\"242\" y=\"60\" width=\"30\" height=\"34\"/><rect x=\"128\" y=\"112\" width=\"30\" height=\"34\"/><rect x=\"185\" y=\"112\" width=\"30\" height=\"34\"/><rect x=\"242\" y=\"112\" width=\"30\" height=\"34\"/><rect x=\"128\" y=\"164\" width=\"30\" height=\"34\"/><rect x=\"242\" y=\"164\" width=\"30\" height=\"34\"/></g> <rect x=\"180\" y=\"190\" width=\"40\" height=\"50\" fill=\"#14213D\"/><path d=\"M160 186 h80 l-10-14 h-60 z\" fill=\"#D2371A\"/> <rect x=\"0\" y=\"240\" width=\"400\" height=\"60\" fill=\"#5FA8C8\"/></svg>" },
  shop: { label: "Boutique", sky: ["#2F2A3A", "#2F2A3A"], svg: "<svg viewBox=\"0 0 400 300\" xmlns=\"http://www.w3.org/2000/svg\"><rect x=\"0\" y=\"0\" width=\"400\" height=\"300\" fill=\"#2F2A3A\"/> <rect x=\"60\" y=\"80\" width=\"280\" height=\"190\" fill=\"#F4EEE6\"/> <path d=\"M50 80 h300 l-12 34 H62 z\" fill=\"#13B5B1\"/> <g fill=\"#FFFFFF\" fill-opacity=\".55\"><path d=\"M80 80 l-6 34 h20 l4-34z M140 80 l-4 34 h20 l2-34z M200 80 v34 h20 v-34z M258 80 l2 34 h20 l-4-34z M316 80 l6 34 h20 l-8-34z\"/></g> <rect x=\"84\" y=\"134\" width=\"100\" height=\"120\" fill=\"#C9D9E3\"/><rect x=\"216\" y=\"134\" width=\"100\" height=\"136\" fill=\"#14213D\"/> <rect x=\"104\" y=\"160\" width=\"22\" height=\"50\" rx=\"4\" fill=\"#F2542D\"/><rect x=\"134\" y=\"168\" width=\"22\" height=\"42\" rx=\"4\" fill=\"#FFC145\"/></svg>" },
  museum: { label: "Musée", sky: ["#CFDCE8", "#CFDCE8"], svg: "<svg viewBox=\"0 0 400 300\" xmlns=\"http://www.w3.org/2000/svg\"><rect x=\"0\" y=\"0\" width=\"400\" height=\"300\" fill=\"#CFDCE8\"/> <path d=\"M60 110 L200 50 L340 110 Z\" fill=\"#E8E1D4\"/> <rect x=\"70\" y=\"110\" width=\"260\" height=\"14\" fill=\"#DCD3C2\"/> <g fill=\"#F2ECE1\"><rect x=\"88\" y=\"124\" width=\"22\" height=\"110\"/><rect x=\"132\" y=\"124\" width=\"22\" height=\"110\"/><rect x=\"176\" y=\"124\" width=\"22\" height=\"110\"/><rect x=\"220\" y=\"124\" width=\"22\" height=\"110\"/><rect x=\"264\" y=\"124\" width=\"22\" height=\"110\"/><rect x=\"304\" y=\"124\" width=\"22\" height=\"110\"/></g> <rect x=\"60\" y=\"234\" width=\"280\" height=\"16\" fill=\"#DCD3C2\"/><rect x=\"0\" y=\"250\" width=\"400\" height=\"50\" fill=\"#B9B2A3\"/></svg>" },
  hongkong: { label: "Port Victoria, Hong Kong", sky: ["#F4B6A6", "#FCE7DD"], image: PHOTO.hongkong },
  bangkok: { label: "Wat Arun, Bangkok", sky: ["#E9C9A8", "#FBEFE0"], image: PHOTO.bangkok },
  macau: { label: "Ruines de Saint-Paul, Macao", sky: ["#E8C2A0", "#FBEBDD"], image: PHOTO.macau },
  egypt: { label: "Pyramides de Gizeh, Égypte", sky: ["#E9C07A", "#CFE6F5"], image: PHOTO.egypt },
  costarica: { label: "Volcan Arenal, Costa Rica", sky: ["#8CC7A0", "#E3F2E0"], image: PHOTO.costarica },
  canada: { label: "Lac Moraine, Canada", sky: ["#8FB8D9", "#E6F0F7"], image: PHOTO.canada },
  greece: { label: "Santorin, Grèce", sky: ["#5B9BD5", "#E9F4FB"], image: PHOTO.greece },
  rio: { label: "Christ Rédempteur, Rio", sky: ["#48C2D0", "#E6F8FA"], image: PHOTO.rio },
  nice: { label: "Promenade des Anglais, Nice", sky: ["#7EC8E3", "#F9E3C5"], image: PHOTO.nice },
  losangeles: { label: "Griffith Observatory, Los Angeles", sky: ["#E8A37E", "#F7DCC8"], image: PHOTO.losangeles },
  barcelona: { label: "Sagrada Família, Barcelone", sky: ["#E9B872", "#FBEBD2"], image: PHOTO.barcelona },
  miami: { label: "Ocean Drive, Miami", sky: ["#F3A9B8", "#CDEBEA"], image: PHOTO.miami },
  marrakech: { label: "Koutoubia, Marrakech", sky: ["#E8A07A", "#F7DCC8"], image: PHOTO.marrakech },
};
