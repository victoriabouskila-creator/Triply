// Catalogue éditorial des destinations illustrées de Triply, avec des mots-clés pour conseiller les voyageurs.
// Ce sont des pistes générales, pas des données vérifiées : pas de prix, d'horaires ni de disponibilités.
// Le budget est un ordre de grandeur sur place (hors vols) ; les saisons sont indicatives.
// La recherche est locale et gratuite : aucun appel à l'IA ni à internet.

import type { Continent } from './types';
import type { SceneKey } from './scenes';

export type Traveler = 'famille' | 'couple' | 'amis' | 'solo';
export type Interest =
  | 'musees' | 'culture' | 'plage' | 'nature' | 'randonnee' | 'gastronomie' | 'shopping'
  | 'nightlife' | 'detente' | 'aventure' | 'romantique' | 'architecture' | 'tendance';
export type Region = 'mediterranee' | 'moyen_orient' | 'caraibes' | 'asie_sud_est' | 'scandinavie' | 'alpes';

export interface Destination {
  key: string;            // identifiant stable
  name: string;           // nom affiché et étape créée
  country: string;
  countryCode: string;    // ISO, pour créer l'étape du voyage
  continent: Continent;
  regions?: Region[];
  scene: SceneKey;
  travelers: Traveler[];
  interests: Interest[];
  budget: 1 | 2 | 3;      // 1 : petit budget · 2 : moyen · 3 : élevé (sur place)
  bestMonths: number[];   // 1 = janvier
  stay: 'week-end' | 'semaine' | 'long';
  pitch: string;
}

export const DESTINATIONS: Destination[] = [
  // ---------- Europe ----------
  { key: 'paris', name: 'Paris', country: 'France', countryCode: 'FR', continent: 'europe', scene: 'paris', travelers: ['couple', 'famille', 'amis', 'solo'], interests: ['musees', 'culture', 'gastronomie', 'shopping', 'romantique', 'architecture', 'tendance'], budget: 3, bestMonths: [4, 5, 6, 9, 10], stay: 'week-end', pitch: 'Grands musées, bistrots et balades le long de la Seine.' },
  { key: 'marseille', name: 'Marseille', country: 'France', countryCode: 'FR', continent: 'europe', regions: ['mediterranee'], scene: 'marseille', travelers: ['amis', 'famille', 'couple'], interests: ['plage', 'nature', 'randonnee', 'gastronomie', 'culture'], budget: 2, bestMonths: [5, 6, 7, 8, 9], stay: 'week-end', pitch: 'Vieux-Port, calanques et cuisine méditerranéenne.' },
  { key: 'nice', name: 'Nice', country: 'France', countryCode: 'FR', continent: 'europe', regions: ['mediterranee'], scene: 'nice', travelers: ['couple', 'famille', 'solo'], interests: ['plage', 'detente', 'gastronomie', 'culture', 'musees'], budget: 3, bestMonths: [5, 6, 7, 8, 9], stay: 'week-end', pitch: 'Baie des Anges, vieille ville et villages perchés.' },
  { key: 'london', name: 'Londres', country: 'Royaume-Uni', countryCode: 'GB', continent: 'europe', scene: 'london', travelers: ['famille', 'amis', 'couple', 'solo'], interests: ['musees', 'culture', 'shopping', 'nightlife', 'tendance'], budget: 3, bestMonths: [5, 6, 7, 8, 9, 12], stay: 'week-end', pitch: 'Musées en accès libre, marchés, comédies musicales et shopping.' },
  { key: 'rome', name: 'Rome', country: 'Italie', countryCode: 'IT', continent: 'europe', regions: ['mediterranee'], scene: 'rome', travelers: ['couple', 'famille', 'amis', 'solo'], interests: ['culture', 'musees', 'gastronomie', 'romantique', 'architecture'], budget: 2, bestMonths: [4, 5, 6, 9, 10], stay: 'week-end', pitch: 'Antiquité à chaque coin de rue, trattorias et places animées.' },
  { key: 'venice', name: 'Venise', country: 'Italie', countryCode: 'IT', continent: 'europe', regions: ['mediterranee'], scene: 'venice', travelers: ['couple', 'famille', 'solo'], interests: ['romantique', 'culture', 'musees', 'architecture'], budget: 3, bestMonths: [4, 5, 6, 9, 10], stay: 'week-end', pitch: 'Canaux, palais et ruelles à explorer à pied.' },
  { key: 'naples', name: 'Naples', country: 'Italie', countryCode: 'IT', continent: 'europe', regions: ['mediterranee'], scene: 'naples', travelers: ['amis', 'couple', 'famille'], interests: ['gastronomie', 'culture', 'plage', 'aventure', 'musees'], budget: 1, bestMonths: [4, 5, 6, 9, 10], stay: 'semaine', pitch: 'Pizza, Vésuve, Pompéi et côte amalfitaine à proximité.' },
  { key: 'barcelona', name: 'Barcelone', country: 'Espagne', countryCode: 'ES', continent: 'europe', regions: ['mediterranee'], scene: 'barcelona', travelers: ['amis', 'couple', 'famille', 'solo'], interests: ['architecture', 'plage', 'nightlife', 'gastronomie', 'musees', 'tendance'], budget: 2, bestMonths: [5, 6, 7, 8, 9], stay: 'week-end', pitch: 'Gaudí, tapas, plage et soirées.' },
  { key: 'seville', name: 'Séville', country: 'Espagne', countryCode: 'ES', continent: 'europe', scene: 'seville', travelers: ['couple', 'amis', 'famille'], interests: ['culture', 'architecture', 'gastronomie', 'romantique', 'nightlife'], budget: 2, bestMonths: [3, 4, 5, 10, 11], stay: 'week-end', pitch: 'Patios fleuris, flamenco et tapas ; très chaud en été.' },
  { key: 'lisbon', name: 'Lisbonne', country: 'Portugal', countryCode: 'PT', continent: 'europe', scene: 'lisbon', travelers: ['amis', 'couple', 'solo', 'famille'], interests: ['culture', 'gastronomie', 'nightlife', 'tendance', 'plage'], budget: 1, bestMonths: [4, 5, 6, 9, 10], stay: 'week-end', pitch: 'Tramways, miradouros, pastéis de nata et plages proches.' },
  { key: 'amsterdam', name: 'Amsterdam', country: 'Pays-Bas', countryCode: 'NL', continent: 'europe', scene: 'amsterdam', travelers: ['amis', 'couple', 'famille', 'solo'], interests: ['musees', 'culture', 'nightlife', 'tendance'], budget: 3, bestMonths: [4, 5, 6, 7, 8, 9], stay: 'week-end', pitch: 'Canaux à vélo, grands musées et cafés.' },
  { key: 'greece', name: 'Santorin', country: 'Grèce', countryCode: 'GR', continent: 'europe', regions: ['mediterranee'], scene: 'greece', travelers: ['couple', 'amis'], interests: ['romantique', 'plage', 'detente', 'tendance'], budget: 3, bestMonths: [5, 6, 9, 10], stay: 'semaine', pitch: 'Couchers de soleil sur la caldeira et villages blancs.' },
  { key: 'athens', name: 'Athènes', country: 'Grèce', countryCode: 'GR', continent: 'europe', regions: ['mediterranee'], scene: 'athens', travelers: ['famille', 'couple', 'amis', 'solo'], interests: ['culture', 'musees', 'gastronomie', 'plage'], budget: 2, bestMonths: [4, 5, 6, 9, 10], stay: 'week-end', pitch: 'Acropole, musées et départ vers les îles.' },
  { key: 'dubrovnik', name: 'Dubrovnik', country: 'Croatie', countryCode: 'HR', continent: 'europe', regions: ['mediterranee'], scene: 'dubrovnik', travelers: ['couple', 'amis', 'famille'], interests: ['culture', 'plage', 'romantique', 'architecture'], budget: 2, bestMonths: [5, 6, 9, 10], stay: 'semaine', pitch: 'Remparts, mer Adriatique et îles voisines.' },
  { key: 'lucerne', name: 'Lucerne', country: 'Suisse', countryCode: 'CH', continent: 'europe', regions: ['alpes'], scene: 'lucerne', travelers: ['famille', 'couple'], interests: ['nature', 'randonnee', 'detente', 'romantique'], budget: 3, bestMonths: [5, 6, 7, 8, 9, 12], stay: 'week-end', pitch: 'Lac, montagnes accessibles en train et vieille ville.' },
  { key: 'oslo', name: 'Oslo', country: 'Norvège', countryCode: 'NO', continent: 'europe', regions: ['scandinavie'], scene: 'oslo', travelers: ['couple', 'famille', 'solo'], interests: ['musees', 'architecture', 'nature', 'randonnee'], budget: 3, bestMonths: [6, 7, 8], stay: 'week-end', pitch: 'Musées, design et porte d’entrée vers les fjords.' },
  { key: 'istanbul', name: 'Istanbul', country: 'Turquie', countryCode: 'TR', continent: 'europe', regions: ['moyen_orient'], scene: 'istanbul', travelers: ['amis', 'couple', 'famille', 'solo'], interests: ['culture', 'gastronomie', 'shopping', 'architecture', 'musees'], budget: 1, bestMonths: [4, 5, 6, 9, 10], stay: 'semaine', pitch: 'Mosquées, bazars et traversées du Bosphore.' },
  // ---------- Asie ----------
  { key: 'tokyo', name: 'Tokyo', country: 'Japon', countryCode: 'JP', continent: 'asia', scene: 'tokyo', travelers: ['amis', 'couple', 'famille', 'solo'], interests: ['culture', 'gastronomie', 'shopping', 'tendance', 'musees', 'nightlife'], budget: 3, bestMonths: [3, 4, 5, 10, 11], stay: 'long', pitch: 'Quartiers contrastés, cuisine et culture pop.' },
  { key: 'kyoto', name: 'Kyoto', country: 'Japon', countryCode: 'JP', continent: 'asia', scene: 'kyoto', travelers: ['couple', 'famille', 'solo'], interests: ['culture', 'nature', 'detente', 'architecture', 'romantique'], budget: 3, bestMonths: [3, 4, 5, 10, 11], stay: 'semaine', pitch: 'Temples, jardins et cerisiers au printemps.' },
  { key: 'bali', name: 'Bali', country: 'Indonésie', countryCode: 'ID', continent: 'asia', regions: ['asie_sud_est'], scene: 'bali', travelers: ['couple', 'amis', 'famille', 'solo'], interests: ['plage', 'nature', 'detente', 'tendance', 'randonnee'], budget: 1, bestMonths: [5, 6, 7, 8, 9], stay: 'long', pitch: 'Rizières, temples, surf et retraites bien-être.' },
  { key: 'bangkok', name: 'Bangkok', country: 'Thaïlande', countryCode: 'TH', continent: 'asia', regions: ['asie_sud_est'], scene: 'bangkok', travelers: ['amis', 'solo', 'couple'], interests: ['gastronomie', 'culture', 'nightlife', 'shopping'], budget: 1, bestMonths: [11, 12, 1, 2], stay: 'semaine', pitch: 'Street food, temples et marchés, avant les îles.' },
  { key: 'hanoi', name: 'Hanoï', country: 'Vietnam', countryCode: 'VN', continent: 'asia', regions: ['asie_sud_est'], scene: 'hanoi', travelers: ['amis', 'solo', 'couple'], interests: ['gastronomie', 'culture', 'aventure', 'nature'], budget: 1, bestMonths: [10, 11, 12, 3, 4], stay: 'long', pitch: 'Vieux quartier, cuisine de rue et baie d’Ha Long.' },
  { key: 'singapore', name: 'Singapour', country: 'Singapour', countryCode: 'SG', continent: 'asia', regions: ['asie_sud_est'], scene: 'singapore', travelers: ['famille', 'couple', 'amis'], interests: ['gastronomie', 'shopping', 'architecture', 'tendance', 'nature', 'musees'], budget: 3, bestMonths: [2, 3, 4, 7, 8], stay: 'week-end', pitch: 'Ville-jardin très propre, idéale en famille ou en escale.' },
  { key: 'hongkong', name: 'Hong Kong', country: 'Hong Kong', countryCode: 'HK', continent: 'asia', scene: 'hongkong', travelers: ['amis', 'couple', 'solo'], interests: ['gastronomie', 'shopping', 'nightlife', 'randonnee', 'tendance', 'musees'], budget: 3, bestMonths: [10, 11, 12, 3, 4], stay: 'semaine', pitch: 'Gratte-ciel, dim sum et randonnées étonnantes.' },
  { key: 'macau', name: 'Macao', country: 'Macao', countryCode: 'MO', continent: 'asia', scene: 'macau', travelers: ['couple', 'amis'], interests: ['culture', 'gastronomie', 'nightlife', 'architecture'], budget: 2, bestMonths: [10, 11, 12], stay: 'week-end', pitch: 'Héritage portugais et casinos, à côté de Hong Kong.' },
  { key: 'taj', name: 'Agra et le Taj Mahal', country: 'Inde', countryCode: 'IN', continent: 'asia', scene: 'taj', travelers: ['couple', 'famille', 'solo'], interests: ['culture', 'architecture', 'romantique', 'aventure'], budget: 1, bestMonths: [10, 11, 12, 1, 2, 3], stay: 'long', pitch: 'Monument emblématique, dans un circuit du Nord de l’Inde.' },
  { key: 'dubai', name: 'Dubaï', country: 'Émirats arabes unis', countryCode: 'AE', continent: 'asia', regions: ['moyen_orient'], scene: 'dubai', travelers: ['famille', 'couple', 'amis'], interests: ['shopping', 'plage', 'architecture', 'detente', 'aventure'], budget: 3, bestMonths: [11, 12, 1, 2, 3], stay: 'semaine', pitch: 'Soleil en hiver, désert, plages et grands centres commerciaux.' },
  { key: 'petra', name: 'Pétra', country: 'Jordanie', countryCode: 'JO', continent: 'asia', regions: ['moyen_orient'], scene: 'petra', travelers: ['amis', 'couple', 'famille', 'solo'], interests: ['culture', 'aventure', 'randonnee', 'nature'], budget: 2, bestMonths: [3, 4, 5, 10, 11], stay: 'semaine', pitch: 'Cité taillée dans la roche, avec le désert du Wadi Rum.' },
  // ---------- Afrique ----------
  { key: 'marrakech', name: 'Marrakech', country: 'Maroc', countryCode: 'MA', continent: 'africa', scene: 'marrakech', travelers: ['amis', 'couple', 'famille'], interests: ['culture', 'shopping', 'gastronomie', 'detente', 'aventure'], budget: 1, bestMonths: [3, 4, 5, 10, 11], stay: 'week-end', pitch: 'Souks, riads, hammams et escapade dans l’Atlas.' },
  { key: 'egypt', name: 'Le Caire et Gizeh', country: 'Égypte', countryCode: 'EG', continent: 'africa', regions: ['moyen_orient'], scene: 'egypt', travelers: ['famille', 'couple', 'amis', 'solo'], interests: ['culture', 'musees', 'aventure'], budget: 1, bestMonths: [10, 11, 12, 1, 2, 3], stay: 'semaine', pitch: 'Pyramides, grands musées et croisière sur le Nil.' },
  // ---------- Amérique du Nord ----------
  { key: 'newyork', name: 'New York', country: 'États-Unis', countryCode: 'US', continent: 'north_america', scene: 'newyork', travelers: ['amis', 'couple', 'famille', 'solo'], interests: ['musees', 'shopping', 'culture', 'gastronomie', 'nightlife', 'tendance'], budget: 3, bestMonths: [4, 5, 6, 9, 10, 12], stay: 'semaine', pitch: 'Musées, quartiers à arpenter, comédies musicales et shopping.' },
  { key: 'washington', name: 'Washington', country: 'États-Unis', countryCode: 'US', continent: 'north_america', scene: 'washington', travelers: ['famille', 'couple', 'solo'], interests: ['musees', 'culture', 'architecture'], budget: 2, bestMonths: [4, 5, 9, 10], stay: 'week-end', pitch: 'Monuments et nombreux musées en accès libre.' },
  { key: 'chicago', name: 'Chicago', country: 'États-Unis', countryCode: 'US', continent: 'north_america', scene: 'chicago', travelers: ['amis', 'couple', 'famille'], interests: ['architecture', 'musees', 'gastronomie', 'nightlife'], budget: 3, bestMonths: [5, 6, 7, 8, 9], stay: 'week-end', pitch: 'Architecture, lac Michigan, musées et blues.' },
  { key: 'miami', name: 'Miami', country: 'États-Unis', countryCode: 'US', continent: 'north_america', scene: 'miami', travelers: ['amis', 'couple'], interests: ['plage', 'nightlife', 'tendance', 'architecture'], budget: 3, bestMonths: [12, 1, 2, 3, 4], stay: 'semaine', pitch: 'Plages, Art déco et soirées.' },
  { key: 'losangeles', name: 'Los Angeles', country: 'États-Unis', countryCode: 'US', continent: 'north_america', scene: 'losangeles', travelers: ['amis', 'famille', 'couple'], interests: ['plage', 'tendance', 'shopping', 'musees', 'nature'], budget: 3, bestMonths: [4, 5, 6, 9, 10], stay: 'semaine', pitch: 'Plages, studios, randonnées et point de départ d’un road trip.' },
  { key: 'sanfrancisco', name: 'San Francisco', country: 'États-Unis', countryCode: 'US', continent: 'north_america', scene: 'sanfrancisco', travelers: ['couple', 'amis', 'famille', 'solo'], interests: ['culture', 'nature', 'gastronomie', 'tendance', 'randonnee'], budget: 3, bestMonths: [5, 6, 9, 10], stay: 'semaine', pitch: 'Collines, Golden Gate et parcs nationaux à quelques heures.' },
  { key: 'canada', name: 'Banff et les Rocheuses', country: 'Canada', countryCode: 'CA', continent: 'north_america', regions: ['alpes'], scene: 'canada', travelers: ['famille', 'couple', 'amis'], interests: ['nature', 'randonnee', 'aventure'], budget: 3, bestMonths: [6, 7, 8, 9], stay: 'long', pitch: 'Lacs turquoise, montagnes et faune sauvage.' },
  { key: 'quebec', name: 'Québec', country: 'Canada', countryCode: 'CA', continent: 'north_america', scene: 'quebec', travelers: ['famille', 'couple'], interests: ['culture', 'gastronomie', 'nature', 'romantique'], budget: 2, bestMonths: [6, 7, 8, 9, 10, 12, 1, 2], stay: 'semaine', pitch: 'Vieille ville en français, couleurs d’automne et hiver enneigé.' },
  { key: 'mexico', name: 'Mexico', country: 'Mexique', countryCode: 'MX', continent: 'north_america', scene: 'mexico', travelers: ['amis', 'couple', 'solo'], interests: ['musees', 'culture', 'gastronomie', 'nightlife'], budget: 1, bestMonths: [11, 12, 1, 2, 3, 4], stay: 'semaine', pitch: 'Musées, cuisine de rue et sites aztèques.' },
  { key: 'havana', name: 'La Havane', country: 'Cuba', countryCode: 'CU', continent: 'north_america', regions: ['caraibes'], scene: 'havana', travelers: ['couple', 'amis'], interests: ['culture', 'nightlife', 'plage', 'architecture'], budget: 1, bestMonths: [11, 12, 1, 2, 3, 4], stay: 'semaine', pitch: 'Façades colorées, musique et voitures d’époque.' },
  { key: 'costarica', name: 'Costa Rica', country: 'Costa Rica', countryCode: 'CR', continent: 'north_america', scene: 'costarica', travelers: ['famille', 'couple', 'amis'], interests: ['nature', 'aventure', 'randonnee', 'plage'], budget: 2, bestMonths: [12, 1, 2, 3, 4], stay: 'long', pitch: 'Volcans, forêts tropicales et faune, deux océans.' },
  // ---------- Amérique du Sud ----------
  { key: 'rio', name: 'Rio de Janeiro', country: 'Brésil', countryCode: 'BR', continent: 'south_america', scene: 'rio', travelers: ['amis', 'couple'], interests: ['plage', 'nightlife', 'nature', 'tendance'], budget: 2, bestMonths: [5, 6, 7, 8, 9, 10], stay: 'semaine', pitch: 'Plages, Pain de Sucre et ambiance festive.' },
  { key: 'buenosaires', name: 'Buenos Aires', country: 'Argentine', countryCode: 'AR', continent: 'south_america', scene: 'buenosaires', travelers: ['couple', 'amis', 'solo'], interests: ['culture', 'gastronomie', 'nightlife', 'musees', 'romantique'], budget: 1, bestMonths: [3, 4, 5, 9, 10, 11], stay: 'semaine', pitch: 'Tango, quartiers colorés et grandes tables.' },
  { key: 'lima', name: 'Lima', country: 'Pérou', countryCode: 'PE', continent: 'south_america', scene: 'lima', travelers: ['amis', 'couple', 'solo'], interests: ['gastronomie', 'culture', 'aventure', 'musees'], budget: 1, bestMonths: [12, 1, 2, 3, 4], stay: 'long', pitch: 'Capitale gastronomique, porte d’entrée vers Cuzco.' },
  { key: 'cartagena', name: 'Carthagène', country: 'Colombie', countryCode: 'CO', continent: 'south_america', regions: ['caraibes'], scene: 'cartagena', travelers: ['couple', 'amis'], interests: ['culture', 'plage', 'romantique', 'nightlife', 'architecture'], budget: 1, bestMonths: [12, 1, 2, 3, 4], stay: 'semaine', pitch: 'Vieille ville colorée et îles des Caraïbes.' },
  // ---------- Océanie ----------
  { key: 'sydney', name: 'Sydney', country: 'Australie', countryCode: 'AU', continent: 'oceania', scene: 'sydney', travelers: ['amis', 'famille', 'couple', 'solo'], interests: ['plage', 'nature', 'culture', 'nightlife'], budget: 3, bestMonths: [10, 11, 12, 1, 2, 3, 4], stay: 'long', pitch: 'Port, plages de surf et balades côtières.' },
  { key: 'melbourne', name: 'Melbourne', country: 'Australie', countryCode: 'AU', continent: 'oceania', scene: 'melbourne', travelers: ['amis', 'couple', 'solo'], interests: ['gastronomie', 'musees', 'tendance', 'culture'], budget: 3, bestMonths: [10, 11, 12, 1, 2, 3, 4], stay: 'semaine', pitch: 'Cafés, ruelles street art et Great Ocean Road.' },
];

// ---------- Recherche par mots-clés ----------

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ');

const CONTINENT_WORDS: [RegExp, Continent][] = [
  [/\beurope\b|\beuropeen/, 'europe'],
  [/\basie\b|\basia\b|\basiatique/, 'asia'],
  [/\bafrique\b|\bafrica/, 'africa'],
  [/amerique du nord|etats unis|\busa\b|\bus\b|\bamerique\b(?! du sud| latine)/, 'north_america'],
  [/amerique du sud|amerique latine|sud americ/, 'south_america'],
  [/oceanie|australie/, 'oceania'],
];
const REGION_WORDS: [RegExp, Region][] = [
  [/mediterran/, 'mediterranee'], [/moyen orient|orient/, 'moyen_orient'], [/caraibe|antilles/, 'caraibes'],
  [/asie du sud est|sud est asiatique/, 'asie_sud_est'], [/scandinav|nordique|pays nordiques/, 'scandinavie'], [/montagne|alpes|lac de montagne/, 'alpes'],
];
const TRAVELER_WORDS: [RegExp, Traveler][] = [
  [/famille|enfant|enfants|kids|bebe|ados?\b|en famille/, 'famille'],
  [/couple|amoureux|lune de miel|en deux|ma femme|mon mari|ma copine|mon copain/, 'couple'],
  [/amis|amies|copines|copains|potes|bande|evjf|evg|entre filles|entre garcons/, 'amis'],
  [/solo|seul|seule/, 'solo'],
];
const INTEREST_WORDS: [RegExp, Interest][] = [
  [/\bmusee|\bexpo|\bart\b|\bpeinture|\bgalerie/, 'musees'],
  [/\bcultur|\bhistoire|\bhistorique|\bmonument|\bpatrimoine|\bruine|\btemple|\bantique|\bdecouverte/, 'culture'],
  [/\bplage|\bmer\b|\bbaignade|\bbronzer|\bsoleil|\biles?\b|\blagon|\bsurf/, 'plage'],
  [/nature|paysage|parc|foret|lac\b|faune|animaux|volcan/, 'nature'],
  [/rando|randonnee|trek|marche|montagne/, 'randonnee'],
  [/gastro|manger|cuisine|food|street food|restaurant|resto|vin\b|tapas/, 'gastronomie'],
  [/shopping|boutique|mode|achats|souk|marche aux puces/, 'shopping'],
  [/\bfete|\bsoiree|\bnuit|\bbars?\b|\bclub|\bsortir|\bnightlife/, 'nightlife'],
  [/detente|repos|reposer|zen|calme|spa|bien etre|farniente/, 'detente'],
  [/aventure|sensation|safari|desert|road trip|roadtrip/, 'aventure'],
  [/romantique|romance|lune de miel|amoureux/, 'romantique'],
  [/architecture|architectural|design/, 'architecture'],
  [/tendance|instagram|tiktok|photo|instagrammable|branche/, 'tendance'],
];
const MONTHS = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'];
const SEASONS: [RegExp, number[]][] = [
  [/\bhiver|\bnoel\b|nouvel an/, [12, 1, 2]], [/\bprintemps|\bpaques/, [3, 4, 5]], [/\bete\b|grandes vacances/, [6, 7, 8]], [/\bautomne|\btoussaint/, [9, 10, 11]],
];

export const INTEREST_LABEL: Record<Interest, string> = {
  musees: 'Musées', culture: 'Culture', plage: 'Plage', nature: 'Nature', randonnee: 'Randonnée', gastronomie: 'Gastronomie',
  shopping: 'Shopping', nightlife: 'Sorties', detente: 'Détente', aventure: 'Aventure', romantique: 'Romantique',
  architecture: 'Architecture', tendance: 'Tendance',
};
const TRAVELER_LABEL: Record<Traveler, string> = { famille: 'En famille', couple: 'En couple', amis: 'Entre amis', solo: 'En solo' };
const CONTINENT_LABEL: Record<Continent, string> = {
  europe: 'Europe', asia: 'Asie', africa: 'Afrique', north_america: 'Amérique du Nord', south_america: 'Amérique du Sud', oceania: 'Océanie', antarctica: 'Antarctique',
};

export interface Criteria {
  continents: Continent[]; regions: Region[]; travelers: Traveler[]; interests: Interest[];
  budget: 1 | 3 | null; months: number[]; weekend: boolean;
}

export function parseQuery(q: string): Criteria {
  const t = ` ${norm(q)} `;
  const pick = <T,>(list: [RegExp, T][]) => [...new Set(list.filter(([re]) => re.test(t)).map(([, v]) => v))];
  const months = [
    ...MONTHS.flatMap((m, i) => (new RegExp(`\\b${m}\\b`).test(t) ? [i + 1] : [])),
    ...SEASONS.flatMap(([re, ms]) => (re.test(t) ? ms : [])),
  ];
  const budget = /pas cher|petit budget|economique|budget serre|peu cher|bon marche|low cost/.test(t) ? 1
    : /luxe|haut de gamme|prestige|5 etoiles|cinq etoiles/.test(t) ? 3 : null;
  return {
    continents: pick(CONTINENT_WORDS), regions: pick(REGION_WORDS), travelers: pick(TRAVELER_WORDS),
    interests: pick(INTEREST_WORDS), budget, months: [...new Set(months)], weekend: /week end|weekend|court sejour|city break|2 jours|3 jours/.test(t),
  };
}

export interface Suggestion { destination: Destination; score: number; reasons: string[] }

// Classe les destinations selon ce que la personne a écrit. Une destination citée par son nom passe devant.
export function suggestDestinations(query: string, limit = 6): { criteria: Criteria; results: Suggestion[]; understood: boolean } {
  const c = parseQuery(query);
  const t = norm(query);
  const named = DESTINATIONS.filter((d) => t.includes(norm(d.name)) || t.includes(norm(d.country)));
  const understood = !!(c.continents.length || c.regions.length || c.travelers.length || c.interests.length || c.budget || c.months.length || c.weekend || named.length);
  if (!understood) return { criteria: c, results: [], understood };

  const onlyNames = named.length > 0 && !(c.continents.length || c.regions.length || c.travelers.length || c.interests.length || c.budget || c.months.length || c.weekend);
  if (onlyNames) return { criteria: c, results: named.slice(0, limit).map((d) => ({ destination: d, score: 20, reasons: [d.country] })), understood };

  const results: Suggestion[] = [];
  for (const d of DESTINATIONS) {
    // Pays ou ville cités, continent et région demandés : filtres stricts.
    if (named.length && !named.includes(d)) continue;
    if (c.continents.length && !c.continents.includes(d.continent)) continue;
    if (c.regions.length && !c.regions.some((r) => d.regions?.includes(r))) continue;
    let score = named.includes(d) ? 20 : 0;
    const reasons: string[] = [];
    if (c.continents.length) reasons.push(CONTINENT_LABEL[d.continent]);
    for (const tr of c.travelers) if (d.travelers.includes(tr)) { score += 3; reasons.push(TRAVELER_LABEL[tr]); }
    for (const i of c.interests) if (d.interests.includes(i)) { score += 3; reasons.push(INTEREST_LABEL[i]); }
    if (c.budget === 1) { if (d.budget === 1) { score += 2; reasons.push('Petit budget'); } else if (d.budget === 3) score -= 3; }
    if (c.budget === 3 && d.budget === 3) { score += 2; reasons.push('Haut de gamme'); }
    if (c.months.length) {
      if (c.months.some((m) => d.bestMonths.includes(m))) { score += 2; reasons.push('Bonne saison'); } else score -= 2;
    }
    if (c.weekend) { if (d.stay === 'week-end') { score += 2; reasons.push('Idéal pour un week-end'); } else if (d.stay === 'long') score -= 2; }
    // Activités demandées : au moins une doit correspondre. Voyageurs demandés : la destination doit leur convenir.
    if (!named.includes(d)) {
      if (c.interests.length && !c.interests.some((i) => d.interests.includes(i))) continue;
      if (c.travelers.length && !c.travelers.some((tr) => d.travelers.includes(tr))) continue;
    }
    results.push({ destination: d, score, reasons });
  }
  results.sort((a, b) => b.score - a.score || a.destination.name.localeCompare(b.destination.name, 'fr'));
  return { criteria: c, results: results.slice(0, limit), understood };
}

export const EXAMPLE_QUERIES = [
  'En famille, musées en Europe',
  'Plage et détente en Asie',
  'Week-end romantique',
  'Petit budget entre amis',
  'Nature et randonnée',
  'Soleil en hiver',
];
