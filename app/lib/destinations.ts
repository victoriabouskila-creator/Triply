// Catalogue éditorial des destinations illustrées de FriendTrip, avec des mots-clés pour conseiller les voyageurs.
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
  { key: 'lyon', name: 'Lyon', country: 'France', countryCode: 'FR', continent: 'europe', scene: 'lyon', travelers: ['couple', 'amis', 'famille', 'solo'], interests: ['gastronomie', 'culture', 'architecture', 'musees'], budget: 2, bestMonths: [4, 5, 6, 9, 10, 12], stay: 'week-end', pitch: 'Bouchons, traboules du Vieux-Lyon et Fête des Lumières en décembre.' },
  { key: 'bordeaux', name: 'Bordeaux', country: 'France', countryCode: 'FR', continent: 'europe', scene: 'bordeaux', travelers: ['couple', 'amis', 'solo'], interests: ['gastronomie', 'architecture', 'culture', 'detente'], budget: 2, bestMonths: [4, 5, 6, 9, 10], stay: 'week-end', pitch: 'Quais, façades classiques et vignobles tout autour.' },
  { key: 'strasbourg', name: 'Strasbourg', country: 'France', countryCode: 'FR', continent: 'europe', scene: 'strasbourg', travelers: ['couple', 'famille', 'amis'], interests: ['culture', 'architecture', 'gastronomie', 'romantique'], budget: 2, bestMonths: [5, 6, 9, 12], stay: 'week-end', pitch: 'Petite France, cathédrale et marché de Noël.' },
  { key: 'valencia', name: 'Valence', country: 'Espagne', countryCode: 'ES', continent: 'europe', regions: ['mediterranee'], scene: 'valencia', travelers: ['famille', 'amis', 'couple'], interests: ['plage', 'architecture', 'gastronomie', 'musees', 'tendance'], budget: 2, bestMonths: [4, 5, 6, 9, 10], stay: 'week-end', pitch: 'Paella, Cité des Arts et des Sciences et plages en ville.' },
  { key: 'granada', name: 'Grenade', country: 'Espagne', countryCode: 'ES', continent: 'europe', scene: 'granada', travelers: ['couple', 'amis', 'famille', 'solo'], interests: ['culture', 'architecture', 'romantique', 'randonnee'], budget: 1, bestMonths: [3, 4, 5, 10, 11], stay: 'week-end', pitch: 'Alhambra, quartier de l’Albaicín et tapas offertes ; billets à réserver tôt.' },
  { key: 'evora', name: 'Évora', country: 'Portugal', countryCode: 'PT', continent: 'europe', scene: 'evora', travelers: ['couple', 'solo', 'famille'], interests: ['culture', 'detente', 'gastronomie', 'architecture'], budget: 1, bestMonths: [3, 4, 5, 9, 10], stay: 'week-end', pitch: 'Ville blanche de l’Alentejo, temple romain et vins de la région.' },
  { key: 'brussels', name: 'Bruxelles', country: 'Belgique', countryCode: 'BE', continent: 'europe', scene: 'brussels', travelers: ['amis', 'couple', 'famille'], interests: ['culture', 'gastronomie', 'musees', 'architecture'], budget: 2, bestMonths: [4, 5, 6, 9, 12], stay: 'week-end', pitch: 'Grand-Place, BD, chocolat et Atomium.' },
  { key: 'dublin', name: 'Dublin', country: 'Irlande', countryCode: 'IE', continent: 'europe', scene: 'dublin', travelers: ['amis', 'solo', 'couple'], interests: ['nightlife', 'culture', 'musees', 'nature'], budget: 3, bestMonths: [5, 6, 7, 8, 9], stay: 'week-end', pitch: 'Pubs et musique live, falaises et campagne à proximité.' },
  { key: 'munich', name: 'Munich', country: 'Allemagne', countryCode: 'DE', continent: 'europe', regions: ['alpes'], scene: 'munich', travelers: ['amis', 'famille', 'couple'], interests: ['culture', 'musees', 'gastronomie', 'nightlife', 'nature'], budget: 2, bestMonths: [5, 6, 7, 9, 12], stay: 'week-end', pitch: 'Brasseries, musées, et Alpes bavaroises toutes proches.' },
  { key: 'salzburg', name: 'Salzbourg', country: 'Autriche', countryCode: 'AT', continent: 'europe', regions: ['alpes'], scene: 'salzburg', travelers: ['couple', 'famille', 'solo'], interests: ['culture', 'romantique', 'nature', 'architecture'], budget: 2, bestMonths: [5, 6, 7, 8, 9, 12], stay: 'week-end', pitch: 'Ville de Mozart, forteresse et lacs de montagne.' },
  { key: 'ljubljana', name: 'Ljubljana', country: 'Slovénie', countryCode: 'SI', continent: 'europe', regions: ['alpes'], scene: 'ljubljana', travelers: ['couple', 'solo', 'amis'], interests: ['culture', 'nature', 'detente', 'romantique'], budget: 1, bestMonths: [5, 6, 7, 8, 9], stay: 'week-end', pitch: 'Petite capitale verte, lac de Bled à moins d’une heure.' },
  { key: 'split', name: 'Split', country: 'Croatie', countryCode: 'HR', continent: 'europe', regions: ['mediterranee'], scene: 'split', travelers: ['amis', 'couple', 'famille'], interests: ['plage', 'culture', 'nightlife', 'nature'], budget: 2, bestMonths: [5, 6, 7, 8, 9], stay: 'semaine', pitch: 'Palais romain habité, plages et îles en bateau.' },
  { key: 'krakow', name: 'Cracovie', country: 'Pologne', countryCode: 'PL', continent: 'europe', scene: 'krakow', travelers: ['amis', 'couple', 'famille', 'solo'], interests: ['culture', 'musees', 'gastronomie', 'nightlife'], budget: 1, bestMonths: [4, 5, 6, 9, 10, 12], stay: 'week-end', pitch: 'Vieille ville, quartier juif et mémoire d’Auschwitz à proximité.' },
  { key: 'bergen', name: 'Bergen', country: 'Norvège', countryCode: 'NO', continent: 'europe', regions: ['scandinavie'], scene: 'bergen', travelers: ['couple', 'famille', 'solo'], interests: ['nature', 'randonnee', 'culture'], budget: 3, bestMonths: [5, 6, 7, 8], stay: 'semaine', pitch: 'Maisons de Bryggen, porte d’entrée des fjords.' },
  { key: 'tromso', name: 'Tromsø', country: 'Norvège', countryCode: 'NO', continent: 'europe', regions: ['scandinavie'], scene: 'tromso', travelers: ['couple', 'amis', 'solo'], interests: ['nature', 'aventure'], budget: 3, bestMonths: [11, 12, 1, 2, 3, 6, 7], stay: 'semaine', pitch: 'Aurores boréales en hiver, soleil de minuit en été.' },
  { key: 'helsinki', name: 'Helsinki', country: 'Finlande', countryCode: 'FI', continent: 'europe', regions: ['scandinavie'], scene: 'helsinki', travelers: ['couple', 'solo', 'famille'], interests: ['architecture', 'detente', 'culture', 'nature'], budget: 3, bestMonths: [6, 7, 8, 12], stay: 'week-end', pitch: 'Design, saunas et îles de l’archipel.' },
  { key: 'tallinn', name: 'Tallinn', country: 'Estonie', countryCode: 'EE', continent: 'europe', regions: ['scandinavie'], scene: 'tallinn', travelers: ['amis', 'couple', 'solo'], interests: ['culture', 'architecture', 'nightlife'], budget: 1, bestMonths: [5, 6, 7, 8, 12], stay: 'week-end', pitch: 'Vieille ville médiévale, à 2 h de ferry d’Helsinki.' },
  { key: 'reykjavik', name: 'Reykjavik', country: 'Islande', countryCode: 'IS', continent: 'europe', regions: ['scandinavie'], scene: 'reykjavik', travelers: ['couple', 'amis', 'solo', 'famille'], interests: ['nature', 'aventure', 'randonnee', 'detente'], budget: 3, bestMonths: [6, 7, 8, 9, 2, 3], stay: 'long', pitch: 'Geysers, cascades, bains chauds et aurores en hiver.' },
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
  { key: 'osaka', name: 'Osaka', country: 'Japon', countryCode: 'JP', continent: 'asia', scene: 'osaka', travelers: ['amis', 'famille', 'couple'], interests: ['gastronomie', 'nightlife', 'shopping', 'culture'], budget: 2, bestMonths: [3, 4, 5, 10, 11], stay: 'semaine', pitch: 'Capitale de la street food, à 15 min de train de Kyoto.' },
  { key: 'shanghai', name: 'Shanghai', country: 'Chine', countryCode: 'CN', continent: 'asia', scene: 'shanghai', travelers: ['amis', 'couple', 'solo'], interests: ['architecture', 'shopping', 'gastronomie', 'nightlife', 'musees'], budget: 2, bestMonths: [4, 5, 10, 11], stay: 'semaine', pitch: 'Le Bund, gratte-ciel et anciennes concessions.' },
  { key: 'taipei', name: 'Taipei', country: 'Taïwan', countryCode: 'TW', continent: 'asia', scene: 'taipei', travelers: ['amis', 'solo', 'couple', 'famille'], interests: ['gastronomie', 'culture', 'nature', 'randonnee'], budget: 2, bestMonths: [3, 4, 5, 10, 11, 12], stay: 'semaine', pitch: 'Marchés de nuit, temples et sources chaudes.' },
  { key: 'busan', name: 'Busan', country: 'Corée du Sud', countryCode: 'KR', continent: 'asia', scene: 'busan', travelers: ['amis', 'couple', 'solo'], interests: ['plage', 'gastronomie', 'culture', 'tendance'], budget: 2, bestMonths: [4, 5, 6, 9, 10], stay: 'semaine', pitch: 'Plages, marché aux poissons et village coloré de Gamcheon.' },
  // Ajoutées le 12/12/2026 (2e lot)
  { key: 'lucca', name: 'Lucques', country: 'Italie', countryCode: 'IT', continent: 'europe', scene: 'lucca', travelers: ['couple',  'famille',  'amis'], interests: ['culture',  'architecture',  'gastronomie',  'romantique'], budget: 2, bestMonths: [4,  5,  6,  9,  10], stay: 'week-end', pitch: 'Remparts plantés d’arbres à faire à vélo, tour aux chênes et ruelles médiévales.' },
  { key: 'sangimignano', name: 'San Gimignano', country: 'Italie', countryCode: 'IT', continent: 'europe', scene: 'sangimignano', travelers: ['couple',  'famille',  'amis'], interests: ['culture',  'architecture',  'gastronomie',  'romantique'], budget: 2, bestMonths: [4,  5,  6,  9,  10], stay: 'week-end', pitch: 'Village aux tours médiévales au milieu des vignes et des oliviers.' },
  { key: 'siena', name: 'Sienne', country: 'Italie', countryCode: 'IT', continent: 'europe', scene: 'siena', travelers: ['couple',  'famille',  'amis',  'solo'], interests: ['culture',  'architecture',  'gastronomie',  'musees'], budget: 2, bestMonths: [4,  5,  6,  9,  10], stay: 'week-end', pitch: 'Piazza del Campo en coquille, cathédrale rayée et Palio en été.' },
  { key: 'montepulciano', name: 'Montepulciano', country: 'Italie', countryCode: 'IT', continent: 'europe', scene: 'montepulciano', travelers: ['couple',  'amis'], interests: ['gastronomie',  'romantique',  'nature',  'detente'], budget: 2, bestMonths: [4,  5,  6,  9,  10], stay: 'week-end', pitch: 'Village perché du Val d’Orcia, caves de vino nobile et paysages de cyprès.' },
  { key: 'fowey', name: 'Fowey', country: 'Royaume-Uni', countryCode: 'GB', continent: 'europe', scene: 'fowey', travelers: ['couple',  'famille'], interests: ['nature',  'detente',  'romantique',  'randonnee'], budget: 2, bestMonths: [5,  6,  7,  8,  9], stay: 'week-end', pitch: 'Petit port sur un estuaire boisé, voiliers et sentier côtier.' },
  { key: 'mevagissey', name: 'Mevagissey', country: 'Royaume-Uni', countryCode: 'GB', continent: 'europe', scene: 'mevagissey', travelers: ['famille',  'couple'], interests: ['gastronomie',  'detente',  'nature'], budget: 2, bestMonths: [5,  6,  7,  8,  9], stay: 'week-end', pitch: 'Port de pêche aux maisons colorées, fish and chips et jardins perdus d’Heligan.' },
  { key: 'falmouth', name: 'Falmouth', country: 'Royaume-Uni', countryCode: 'GB', continent: 'europe', scene: 'falmouth', travelers: ['famille',  'couple',  'amis'], interests: ['culture',  'plage',  'nature',  'musees'], budget: 2, bestMonths: [5,  6,  7,  8,  9], stay: 'week-end', pitch: 'Château Tudor, musée maritime et plages abritées.' },
  { key: 'stives', name: 'Saint Ives', country: 'Royaume-Uni', countryCode: 'GB', continent: 'europe', scene: 'stives', travelers: ['couple',  'famille',  'amis'], interests: ['plage',  'musees',  'detente',  'gastronomie'], budget: 2, bestMonths: [5,  6,  7,  8,  9], stay: 'week-end', pitch: 'Plages turquoise, ruelles d’artistes et Tate St Ives.' },
  { key: 'selfoss', name: 'Selfoss', country: 'Islande', countryCode: 'IS', continent: 'europe', scene: 'selfoss', travelers: ['couple',  'famille',  'amis'], interests: ['nature',  'aventure'], budget: 3, bestMonths: [6,  7,  8,  9], stay: 'week-end', pitch: 'Petite ville sur la rivière, porte d’entrée du Cercle d’or et de la côte sud.' },
  { key: 'seljalandsfoss', name: 'Seljalandsfoss', country: 'Islande', countryCode: 'IS', continent: 'europe', scene: 'seljalandsfoss', travelers: ['couple',  'amis',  'famille',  'solo'], interests: ['nature',  'randonnee',  'aventure'], budget: 3, bestMonths: [6,  7,  8,  9], stay: 'week-end', pitch: 'Cascade derrière laquelle on peut marcher, sur la route 1.' },
  { key: 'skogafoss', name: 'Skógafoss', country: 'Islande', countryCode: 'IS', continent: 'europe', scene: 'skogafoss', travelers: ['couple',  'amis',  'famille',  'solo'], interests: ['nature',  'randonnee',  'aventure'], budget: 3, bestMonths: [6,  7,  8,  9], stay: 'week-end', pitch: 'Rideau d’eau de 60 m, arcs-en-ciel et début de la randonnée de Fimmvörðuháls.' },
  { key: 'vik', name: 'Vík', country: 'Islande', countryCode: 'IS', continent: 'europe', scene: 'vik', travelers: ['couple',  'amis',  'famille',  'solo'], interests: ['nature',  'aventure',  'plage'], budget: 3, bestMonths: [6,  7,  8,  9], stay: 'week-end', pitch: 'Plage de sable noir de Reynisfjara, orgues basaltiques et macareux.' },
  { key: 'galway', name: 'Galway', country: 'Irlande', countryCode: 'IE', continent: 'europe', scene: 'galway', travelers: ['amis',  'couple',  'solo'], interests: ['nightlife',  'culture',  'gastronomie'], budget: 2, bestMonths: [5,  6,  7,  8,  9], stay: 'week-end', pitch: 'Pubs et musique live, quais colorés et départ vers le Connemara.' },
  { key: 'doolin', name: 'Doolin', country: 'Irlande', countryCode: 'IE', continent: 'europe', scene: 'doolin', travelers: ['amis',  'couple',  'solo'], interests: ['culture',  'nightlife',  'nature',  'randonnee'], budget: 2, bestMonths: [5,  6,  7,  8,  9], stay: 'week-end', pitch: 'Village de la musique traditionnelle, au bord du Burren.' },
  { key: 'moher', name: 'Falaises de Moher', country: 'Irlande', countryCode: 'IE', continent: 'europe', scene: 'moher', travelers: ['couple',  'amis',  'famille',  'solo'], interests: ['nature',  'randonnee'], budget: 2, bestMonths: [5,  6,  7,  8,  9], stay: 'week-end', pitch: 'Falaises de 200 m sur l’Atlantique, sentier côtier jusqu’à Doolin.' },
  { key: 'lahinch', name: 'Lahinch', country: 'Irlande', countryCode: 'IE', continent: 'europe', scene: 'lahinch', travelers: ['amis',  'couple',  'solo'], interests: ['plage',  'aventure',  'detente'], budget: 2, bestMonths: [5,  6,  7,  8,  9], stay: 'week-end', pitch: 'Grande plage de surf et village coloré face à l’Atlantique.' },
  { key: 'canmore', name: 'Canmore', country: 'Canada', countryCode: 'CA', continent: 'north_america', scene: 'canmore', travelers: ['famille',  'couple',  'amis'], interests: ['nature',  'randonnee',  'aventure'], budget: 2, bestMonths: [6,  7,  8,  9,  12,  1,  2], stay: 'week-end', pitch: 'Les Trois Sœurs, rivière Bow et randonnées, aux portes de Banff.' },
  { key: 'banff', name: 'Banff', country: 'Canada', countryCode: 'CA', continent: 'north_america', scene: 'banff', travelers: ['famille',  'couple',  'amis'], interests: ['nature',  'randonnee',  'detente',  'shopping'], budget: 3, bestMonths: [6,  7,  8,  9,  12,  1,  2], stay: 'week-end', pitch: 'Petite ville de montagne, sources chaudes et télécabine du mont Sulphur.' },
  { key: 'lakelouise', name: 'Lac Louise', country: 'Canada', countryCode: 'CA', continent: 'north_america', scene: 'lakelouise', travelers: ['couple',  'famille',  'amis'], interests: ['nature',  'randonnee',  'romantique'], budget: 3, bestMonths: [6,  7,  8,  9], stay: 'week-end', pitch: 'Lac turquoise sous le glacier Victoria, canoë et lac Moraine tout proche.' },
  { key: 'jasper', name: 'Jasper', country: 'Canada', countryCode: 'CA', continent: 'north_america', scene: 'jasper', travelers: ['famille',  'couple',  'amis'], interests: ['nature',  'randonnee',  'aventure'], budget: 2, bestMonths: [6,  7,  8,  9], stay: 'semaine', pitch: 'Bout de la promenade des Glaciers, faune sauvage et ciel étoilé.' },
  { key: 'hakone', name: 'Hakone', country: 'Japon', countryCode: 'JP', continent: 'asia', scene: 'hakone', travelers: ['couple',  'famille',  'solo'], interests: ['nature',  'detente',  'culture',  'romantique'], budget: 3, bestMonths: [3,  4,  5,  10,  11], stay: 'week-end', pitch: 'Onsen, lac Ashi et vue sur le mont Fuji, à 1 h 30 de Tokyo.' },
  { key: 'ayutthaya', name: 'Ayutthaya', country: 'Thaïlande', countryCode: 'TH', continent: 'asia', scene: 'ayutthaya', travelers: ['couple',  'amis',  'famille',  'solo'], interests: ['culture',  'architecture',  'aventure'], budget: 1, bestMonths: [11,  12,  1,  2], stay: 'week-end', pitch: 'Ancienne capitale du Siam : temples en ruines à visiter à vélo.' },
  { key: 'chiangmai', name: 'Chiang Mai', country: 'Thaïlande', countryCode: 'TH', continent: 'asia', scene: 'chiangmai', travelers: ['couple',  'amis',  'solo',  'famille'], interests: ['culture',  'gastronomie',  'nature',  'detente'], budget: 1, bestMonths: [11,  12,  1,  2], stay: 'semaine', pitch: 'Temples dorés, marchés de nuit, cours de cuisine et montagnes du Nord.' },
  { key: 'krabi', name: 'Krabi', country: 'Thaïlande', countryCode: 'TH', continent: 'asia', scene: 'krabi', travelers: ['couple',  'amis',  'famille'], interests: ['plage',  'nature',  'aventure',  'detente'], budget: 1, bestMonths: [11,  12,  1,  2,  3,  4], stay: 'semaine', pitch: 'Falaises calcaires, plages de Railay et îles en bateau long-tail.' },
  { key: 'seoul', name: 'Séoul', country: 'Corée du Sud', countryCode: 'KR', continent: 'asia', scene: 'seoul', travelers: ['amis',  'couple',  'solo',  'famille'], interests: ['culture',  'shopping',  'gastronomie',  'tendance',  'nightlife'], budget: 2, bestMonths: [4,  5,  9,  10,  11], stay: 'semaine', pitch: 'Palais royaux, quartiers branchés, K-beauty et street food.' },
  { key: 'jeonju', name: 'Jeonju', country: 'Corée du Sud', countryCode: 'KR', continent: 'asia', scene: 'jeonju', travelers: ['couple',  'amis',  'solo'], interests: ['culture',  'gastronomie',  'architecture'], budget: 1, bestMonths: [4,  5,  9,  10,  11], stay: 'week-end', pitch: 'Village de maisons traditionnelles hanok et berceau du bibimbap.' },
  { key: 'gyeongju', name: 'Gyeongju', country: 'Corée du Sud', countryCode: 'KR', continent: 'asia', scene: 'gyeongju', travelers: ['couple',  'famille',  'solo'], interests: ['culture',  'architecture',  'nature'], budget: 1, bestMonths: [4,  5,  9,  10,  11], stay: 'week-end', pitch: 'Ancienne capitale de Silla : tumulus, temples et étang de Woljeong.' },
  { key: 'hue', name: 'Hué', country: 'Vietnam', countryCode: 'VN', continent: 'asia', scene: 'hue', travelers: ['couple',  'amis',  'solo',  'famille'], interests: ['culture',  'architecture',  'gastronomie'], budget: 1, bestMonths: [2,  3,  4,  5], stay: 'week-end', pitch: 'Citadelle impériale, tombeaux des empereurs et rivière des Parfums.' },
  { key: 'saigon', name: 'Hô Chi Minh-Ville', country: 'Vietnam', countryCode: 'VN', continent: 'asia', scene: 'saigon', travelers: ['amis',  'couple',  'solo'], interests: ['gastronomie',  'culture',  'nightlife',  'shopping'], budget: 1, bestMonths: [12,  1,  2,  3,  4], stay: 'semaine', pitch: 'Scooters, street food, architecture coloniale et delta du Mékong.' },
  { key: 'bari', name: 'Bari', country: 'Italie', countryCode: 'IT', continent: 'europe', scene: 'bari', travelers: ['amis',  'couple',  'famille'], interests: ['culture',  'gastronomie',  'plage'], budget: 1, bestMonths: [5,  6,  7,  9,  10], stay: 'week-end', pitch: 'Vieille ville où l’on fait les orecchiette dans la rue, basilique Saint-Nicolas.' },
  { key: 'polignano', name: 'Polignano a Mare', country: 'Italie', countryCode: 'IT', continent: 'europe', scene: 'polignano', travelers: ['couple',  'amis'], interests: ['plage',  'romantique',  'gastronomie'], budget: 2, bestMonths: [5,  6,  7,  8,  9], stay: 'week-end', pitch: 'Maisons blanches sur la falaise et crique de Lama Monachile.' },
  { key: 'monopoli', name: 'Monopoli', country: 'Italie', countryCode: 'IT', continent: 'europe', scene: 'monopoli', travelers: ['couple',  'famille',  'amis'], interests: ['plage',  'culture',  'detente',  'gastronomie'], budget: 1, bestMonths: [5,  6,  7,  8,  9], stay: 'week-end', pitch: 'Port aux barques bleues, remparts et petites criques.' },
  { key: 'ostuni', name: 'Ostuni', country: 'Italie', countryCode: 'IT', continent: 'europe', scene: 'ostuni', travelers: ['couple',  'famille',  'amis'], interests: ['culture',  'romantique',  'gastronomie',  'detente'], budget: 2, bestMonths: [5,  6,  7,  9,  10], stay: 'week-end', pitch: 'La « ville blanche » au milieu des oliviers, trulli d’Alberobello à côté.' },
  { key: 'cadiz', name: 'Cadix', country: 'Espagne', countryCode: 'ES', continent: 'europe', scene: 'cadiz', travelers: ['amis',  'couple',  'famille'], interests: ['culture',  'plage',  'gastronomie'], budget: 1, bestMonths: [4,  5,  6,  9,  10], stay: 'week-end', pitch: 'Une des plus vieilles villes d’Europe, plages en ville et poisson frit.' },
  { key: 'vejer', name: 'Vejer de la Frontera', country: 'Espagne', countryCode: 'ES', continent: 'europe', scene: 'vejer', travelers: ['couple',  'amis'], interests: ['culture',  'romantique',  'gastronomie',  'detente'], budget: 1, bestMonths: [4,  5,  6,  9,  10], stay: 'week-end', pitch: 'Village blanc perché, ruelles mauresques et plages de la Costa de la Luz.' },
  { key: 'tarifa', name: 'Tarifa', country: 'Espagne', countryCode: 'ES', continent: 'europe', scene: 'tarifa', travelers: ['amis',  'couple',  'solo'], interests: ['plage',  'aventure',  'nature',  'nightlife'], budget: 1, bestMonths: [5,  6,  7,  8,  9], stay: 'week-end', pitch: 'Kitesurf, dunes de Bolonia et vue sur le Maroc.' },
  { key: 'estepona', name: 'Estepona', country: 'Espagne', countryCode: 'ES', continent: 'europe', scene: 'estepona', travelers: ['famille',  'couple'], interests: ['plage',  'detente',  'gastronomie'], budget: 2, bestMonths: [4,  5,  6,  9,  10], stay: 'week-end', pitch: 'Ruelles blanches couvertes de fleurs et plages de la Costa del Sol.' },
  { key: 'saintmalo', name: 'Saint-Malo', country: 'France', countryCode: 'FR', continent: 'europe', scene: 'saintmalo', travelers: ['famille',  'couple',  'amis'], interests: ['culture',  'plage',  'gastronomie'], budget: 2, bestMonths: [5,  6,  7,  8,  9], stay: 'week-end', pitch: 'Cité corsaire entourée de remparts, grandes marées et plages.' },
  { key: 'cancale', name: 'Cancale', country: 'France', countryCode: 'FR', continent: 'europe', scene: 'cancale', travelers: ['couple',  'famille'], interests: ['gastronomie',  'nature',  'detente'], budget: 2, bestMonths: [4,  5,  6,  7,  8,  9], stay: 'week-end', pitch: 'Huîtres au bord du port, vue sur le Mont-Saint-Michel.' },
  { key: 'dinan', name: 'Dinan', country: 'France', countryCode: 'FR', continent: 'europe', scene: 'dinan', travelers: ['couple',  'famille'], interests: ['culture',  'architecture',  'romantique'], budget: 1, bestMonths: [4,  5,  6,  7,  8,  9], stay: 'week-end', pitch: 'Ville médiévale à colombages et petit port sur la Rance.' },
  { key: 'frehel', name: 'Cap Fréhel', country: 'France', countryCode: 'FR', continent: 'europe', scene: 'frehel', travelers: ['famille',  'couple',  'amis'], interests: ['nature',  'randonnee',  'plage'], budget: 1, bestMonths: [5,  6,  7,  8,  9], stay: 'week-end', pitch: 'Falaises de grès rose, landes de bruyère et fort la Latte.' },
  { key: 'blois', name: 'Blois', country: 'France', countryCode: 'FR', continent: 'europe', scene: 'blois', travelers: ['famille',  'couple'], interests: ['culture',  'architecture',  'musees'], budget: 2, bestMonths: [4,  5,  6,  7,  8,  9], stay: 'week-end', pitch: 'Château royal, escalier François Ier et maison de la magie.' },
  { key: 'cheverny', name: 'Cheverny', country: 'France', countryCode: 'FR', continent: 'europe', scene: 'cheverny', travelers: ['famille',  'couple'], interests: ['culture',  'architecture',  'nature'], budget: 2, bestMonths: [4,  5,  6,  7,  8,  9], stay: 'week-end', pitch: 'Château meublé qui a inspiré Moulinsart, jardins et chenil.' },
  { key: 'chambord', name: 'Chambord', country: 'France', countryCode: 'FR', continent: 'europe', scene: 'chambord', travelers: ['famille',  'couple',  'amis'], interests: ['culture',  'architecture',  'nature'], budget: 2, bestMonths: [4,  5,  6,  7,  8,  9], stay: 'week-end', pitch: 'Le plus grand château de la Loire, escalier à double révolution et forêt.' },
  { key: 'beaugency', name: 'Beaugency', country: 'France', countryCode: 'FR', continent: 'europe', scene: 'beaugency', travelers: ['famille',  'couple'], interests: ['culture',  'nature',  'detente'], budget: 1, bestMonths: [4,  5,  6,  7,  8,  9], stay: 'week-end', pitch: 'Petite cité médiévale et long pont sur la Loire, à vélo.' },
  { key: 'holbrook', name: 'Holbrook', country: 'États-Unis', countryCode: 'US', continent: 'north_america', scene: 'holbrook', travelers: ['amis',  'couple',  'famille'], interests: ['aventure',  'nature',  'tendance'], budget: 1, bestMonths: [4,  5,  6,  9,  10], stay: 'week-end', pitch: 'Wigwam Motel de la Route 66 et forêt pétrifiée.' },
  { key: 'winslow', name: 'Winslow', country: 'États-Unis', countryCode: 'US', continent: 'north_america', scene: 'winslow', travelers: ['amis',  'couple'], interests: ['culture',  'aventure'], budget: 1, bestMonths: [4,  5,  6,  9,  10], stay: 'week-end', pitch: 'Le coin de rue des Eagles sur la Route 66 et le Meteor Crater.' },
  { key: 'flagstaff', name: 'Flagstaff', country: 'États-Unis', countryCode: 'US', continent: 'north_america', scene: 'flagstaff', travelers: ['amis',  'couple',  'famille'], interests: ['nature',  'randonnee',  'aventure'], budget: 2, bestMonths: [5,  6,  9,  10], stay: 'week-end', pitch: 'Ville de montagne de la Route 66, ciel étoilé et Sedona tout près.' },
  { key: 'williams', name: 'Williams', country: 'États-Unis', countryCode: 'US', continent: 'north_america', scene: 'williams', travelers: ['famille',  'amis',  'couple'], interests: ['aventure',  'nature',  'culture'], budget: 2, bestMonths: [4,  5,  6,  9,  10], stay: 'week-end', pitch: 'Rue rétro de la Route 66 et train vers le Grand Canyon.' },
  // Ajoutées le 12/12/2026
  { key: 'aveiro', name: 'Aveiro', country: 'Portugal', countryCode: 'PT', continent: 'europe', scene: 'aveiro', travelers: ['couple', 'famille', 'amis'], interests: ['culture', 'gastronomie', 'architecture', 'plage'], budget: 1, bestMonths: [5, 6, 7, 8, 9], stay: 'week-end', pitch: 'La « Venise portugaise » : canaux, moliceiros colorés et maisons rayées de Costa Nova.' },
  { key: 'nazare', name: 'Nazaré', country: 'Portugal', countryCode: 'PT', continent: 'europe', scene: 'nazare', travelers: ['amis', 'couple', 'famille', 'solo'], interests: ['plage', 'nature', 'aventure', 'gastronomie'], budget: 1, bestMonths: [6, 7, 8, 9, 11, 12, 1, 2], stay: 'week-end', pitch: 'Village de pêcheurs, grande plage l’été et vagues géantes l’hiver depuis le phare.' },
  { key: 'peniche', name: 'Peniche', country: 'Portugal', countryCode: 'PT', continent: 'europe', scene: 'peniche', travelers: ['amis', 'solo', 'couple'], interests: ['plage', 'aventure', 'nature', 'gastronomie'], budget: 1, bestMonths: [5, 6, 7, 8, 9, 10], stay: 'week-end', pitch: 'Spot de surf, forteresse au bord de l’océan et îles Berlengas.' },
  { key: 'ericeira', name: 'Ericeira', country: 'Portugal', countryCode: 'PT', continent: 'europe', scene: 'ericeira', travelers: ['amis', 'couple', 'solo'], interests: ['plage', 'aventure', 'detente', 'gastronomie', 'tendance'], budget: 2, bestMonths: [5, 6, 7, 8, 9, 10], stay: 'week-end', pitch: 'Village blanc et bleu, réserve mondiale de surf, à 45 minutes de Lisbonne.' },
  { key: 'avignon', name: 'Avignon', country: 'France', countryCode: 'FR', continent: 'europe', regions: ['mediterranee'], scene: 'avignon', travelers: ['couple', 'famille', 'amis'], interests: ['culture', 'architecture', 'gastronomie', 'musees'], budget: 2, bestMonths: [4, 5, 6, 7, 9, 10], stay: 'week-end', pitch: 'Palais des Papes, pont Saint-Bénezet et festival de théâtre en juillet.' },
  { key: 'saintremy', name: 'Saint-Rémy-de-Provence', country: 'France', countryCode: 'FR', continent: 'europe', regions: ['mediterranee'], scene: 'saintremy', travelers: ['couple', 'amis', 'famille'], interests: ['detente', 'gastronomie', 'romantique', 'culture', 'shopping'], budget: 3, bestMonths: [5, 6, 7, 9], stay: 'week-end', pitch: 'Places ombragées, marché du mercredi et Alpilles, sur les pas de Van Gogh.' },
  { key: 'baux', name: 'Les Baux-de-Provence', country: 'France', countryCode: 'FR', continent: 'europe', regions: ['mediterranee'], scene: 'baux', travelers: ['couple', 'famille', 'amis'], interests: ['culture', 'nature', 'romantique', 'musees'], budget: 2, bestMonths: [4, 5, 6, 9, 10], stay: 'week-end', pitch: 'Village perché, oliveraies et Carrières des Lumières.' },
  { key: 'arles', name: 'Arles', country: 'France', countryCode: 'FR', continent: 'europe', regions: ['mediterranee'], scene: 'arles', travelers: ['couple', 'famille', 'amis', 'solo'], interests: ['culture', 'architecture', 'musees', 'nature'], budget: 2, bestMonths: [4, 5, 6, 7, 9, 10], stay: 'week-end', pitch: 'Arènes romaines, rencontres de la photo et porte de la Camargue.' },
  { key: 'monterey', name: 'Monterey', country: 'États-Unis', countryCode: 'US', continent: 'north_america', scene: 'monterey', travelers: ['famille', 'couple', 'amis'], interests: ['nature', 'gastronomie', 'musees'], budget: 3, bestMonths: [5, 6, 7, 8, 9, 10], stay: 'week-end', pitch: 'Cannery Row, grand aquarium et loutres de mer dans la baie.' },
  { key: 'carmel', name: 'Carmel-by-the-Sea', country: 'États-Unis', countryCode: 'US', continent: 'north_america', scene: 'carmel', travelers: ['couple', 'famille'], interests: ['romantique', 'detente', 'gastronomie', 'plage', 'shopping'], budget: 3, bestMonths: [5, 6, 7, 8, 9, 10], stay: 'week-end', pitch: 'Cottages de conte de fées, galeries et plage de sable blanc.' },
  { key: 'bigsur', name: 'Big Sur', country: 'États-Unis', countryCode: 'US', continent: 'north_america', scene: 'bigsur', travelers: ['couple', 'amis', 'solo'], interests: ['nature', 'randonnee', 'aventure', 'romantique'], budget: 3, bestMonths: [4, 5, 6, 9, 10], stay: 'week-end', pitch: 'Falaises sur le Pacifique, pont de Bixby Creek et séquoias, sur la Highway 1.' },
  { key: 'santabarbara', name: 'Santa Barbara', country: 'États-Unis', countryCode: 'US', continent: 'north_america', scene: 'santabarbara', travelers: ['couple', 'famille', 'amis'], interests: ['plage', 'gastronomie', 'detente', 'architecture', 'culture'], budget: 3, bestMonths: [4, 5, 6, 7, 8, 9, 10], stay: 'week-end', pitch: 'Architecture espagnole, plages, vignobles et ambiance de Riviera californienne.' },
  // Ajoutées le 11/12/2026
  { key: 'machupicchu', name: 'Machu Picchu', country: 'Pérou', countryCode: 'PE', continent: 'south_america', scene: 'machupicchu', travelers: ['amis', 'couple', 'solo'], interests: ['aventure', 'randonnee', 'culture', 'nature'], budget: 2, bestMonths: [5, 6, 7, 8, 9], stay: 'semaine', pitch: 'Citadelle inca en altitude, accessible en train ou par le chemin de l’Inca.' },
  { key: 'borabora', name: 'Bora Bora', country: 'Polynésie française', countryCode: 'PF', continent: 'oceania', scene: 'borabora', travelers: ['couple'], interests: ['plage', 'detente', 'romantique', 'nature'], budget: 3, bestMonths: [5, 6, 7, 8, 9, 10], stay: 'semaine', pitch: 'Lagon turquoise, bungalows sur pilotis et mont Otemanu.' },
  { key: 'cairo', name: 'Le Caire', country: 'Égypte', countryCode: 'EG', continent: 'africa', scene: 'cairo', travelers: ['famille', 'couple', 'amis', 'solo'], interests: ['culture', 'musees', 'aventure', 'gastronomie'], budget: 1, bestMonths: [10, 11, 12, 1, 2, 3], stay: 'semaine', pitch: 'Felouques sur le Nil, souks, pyramides de Gizeh tout près.' },
  { key: 'hoian', name: 'Hoi An', country: 'Vietnam', countryCode: 'VN', continent: 'asia', scene: 'hoian', travelers: ['couple', 'amis', 'famille', 'solo'], interests: ['culture', 'gastronomie', 'shopping', 'romantique', 'plage'], budget: 1, bestMonths: [2, 3, 4, 5], stay: 'semaine', pitch: 'Vieille ville aux lanternes, tailleurs sur mesure et plages d’An Bang.' },
  { key: 'sidibousaid', name: 'Sidi Bou Saïd', country: 'Tunisie', countryCode: 'TN', continent: 'africa', regions: ['mediterranee'], scene: 'sidibousaid', travelers: ['couple', 'amis', 'famille'], interests: ['culture', 'romantique', 'plage', 'detente', 'architecture'], budget: 1, bestMonths: [4, 5, 6, 9, 10], stay: 'week-end', pitch: 'Village blanc et bleu au-dessus de la mer, près de Tunis et de Carthage.' },
  { key: 'hobart', name: 'Hobart', country: 'Australie', countryCode: 'AU', continent: 'oceania', scene: 'hobart', travelers: ['couple', 'amis', 'solo'], interests: ['nature', 'gastronomie', 'randonnee', 'musees'], budget: 2, bestMonths: [12, 1, 2, 3], stay: 'semaine', pitch: 'Port en grès, marché de Salamanca, mont Wellington et nature de Tasmanie.' },
  { key: 'chamonix', name: 'Chamonix', country: 'France', countryCode: 'FR', continent: 'europe', regions: ['alpes'], scene: 'chamonix', travelers: ['amis', 'famille', 'couple'], interests: ['nature', 'randonnee', 'aventure'], budget: 3, bestMonths: [1, 2, 3, 7, 8], stay: 'week-end', pitch: 'Ski, randonnée et téléphériques au pied du mont Blanc.' },
  { key: 'colmar', name: 'Colmar', country: 'France', countryCode: 'FR', continent: 'europe', scene: 'colmar', travelers: ['couple', 'famille', 'amis'], interests: ['culture', 'gastronomie', 'romantique', 'architecture'], budget: 2, bestMonths: [5, 6, 9, 12], stay: 'week-end', pitch: 'Maisons à colombages, Petite Venise, route des vins et marchés de Noël.' },
  { key: 'pisa', name: 'Pise', country: 'Italie', countryCode: 'IT', continent: 'europe', regions: ['mediterranee'], scene: 'pisa', travelers: ['famille', 'couple', 'amis'], interests: ['culture', 'architecture'], budget: 2, bestMonths: [4, 5, 6, 9, 10], stay: 'week-end', pitch: 'Tour penchée et place des Miracles, à une heure de Florence.' },
  { key: 'verona', name: 'Vérone', country: 'Italie', countryCode: 'IT', continent: 'europe', scene: 'verona', travelers: ['couple', 'amis', 'famille'], interests: ['culture', 'romantique', 'gastronomie', 'architecture'], budget: 2, bestMonths: [4, 5, 6, 7, 9], stay: 'week-end', pitch: 'Arènes romaines, opéra en plein air et lac de Garde tout proche.' },
  { key: 'sintra', name: 'Sintra', country: 'Portugal', countryCode: 'PT', continent: 'europe', scene: 'sintra', travelers: ['famille', 'couple', 'amis'], interests: ['culture', 'nature', 'architecture', 'romantique'], budget: 2, bestMonths: [4, 5, 6, 9, 10], stay: 'week-end', pitch: 'Palais colorés dans la forêt, à quarante minutes de Lisbonne.' },
  { key: 'zermatt', name: 'Zermatt', country: 'Suisse', countryCode: 'CH', continent: 'europe', regions: ['alpes'], scene: 'zermatt', travelers: ['couple', 'amis', 'famille'], interests: ['nature', 'randonnee', 'aventure', 'detente'], budget: 3, bestMonths: [1, 2, 3, 7, 8], stay: 'week-end', pitch: 'Village sans voitures au pied du Cervin, ski et randonnée.' },
  { key: 'siemreap', name: 'Siem Reap et Angkor', country: 'Cambodge', countryCode: 'KH', continent: 'asia', regions: ['asie_sud_est'], scene: 'siemreap', travelers: ['couple', 'amis', 'famille', 'solo'], interests: ['culture', 'aventure', 'architecture'], budget: 1, bestMonths: [11, 12, 1, 2, 3], stay: 'semaine', pitch: 'Temples d’Angkor au lever du soleil.' },
  { key: 'jaipur', name: 'Jaipur', country: 'Inde', countryCode: 'IN', continent: 'asia', scene: 'jaipur', travelers: ['couple', 'amis', 'famille', 'solo'], interests: ['culture', 'architecture', 'shopping', 'aventure'], budget: 1, bestMonths: [10, 11, 12, 1, 2, 3], stay: 'semaine', pitch: 'La ville rose du Rajasthan, forts et palais.' },
  { key: 'abudhabi', name: 'Abou Dabi', country: 'Émirats arabes unis', countryCode: 'AE', continent: 'asia', regions: ['moyen_orient'], scene: 'abudhabi', travelers: ['famille', 'couple'], interests: ['culture', 'musees', 'plage', 'architecture', 'detente'], budget: 3, bestMonths: [11, 12, 1, 2, 3], stay: 'week-end', pitch: 'Grande Mosquée, Louvre Abou Dabi et plages.' },
  { key: 'doha', name: 'Doha', country: 'Qatar', countryCode: 'QA', continent: 'asia', regions: ['moyen_orient'], scene: 'doha', travelers: ['famille', 'couple', 'solo'], interests: ['musees', 'architecture', 'shopping', 'detente'], budget: 3, bestMonths: [11, 12, 1, 2, 3], stay: 'week-end', pitch: 'Musées, souk et corniche, souvent en escale.' },
  // ---------- Afrique ----------
  { key: 'marrakech', name: 'Marrakech', country: 'Maroc', countryCode: 'MA', continent: 'africa', scene: 'marrakech', travelers: ['amis', 'couple', 'famille'], interests: ['culture', 'shopping', 'gastronomie', 'detente', 'aventure'], budget: 1, bestMonths: [3, 4, 5, 10, 11], stay: 'week-end', pitch: 'Souks, riads, hammams et escapade dans l’Atlas.' },
  { key: 'egypt', name: 'Le Caire et Gizeh', country: 'Égypte', countryCode: 'EG', continent: 'africa', regions: ['moyen_orient'], scene: 'egypt', travelers: ['famille', 'couple', 'amis', 'solo'], interests: ['culture', 'musees', 'aventure'], budget: 1, bestMonths: [10, 11, 12, 1, 2, 3], stay: 'semaine', pitch: 'Pyramides, grands musées et croisière sur le Nil.' },
  { key: 'zanzibar', name: 'Zanzibar', country: 'Tanzanie', countryCode: 'TZ', continent: 'africa', scene: 'zanzibar', travelers: ['couple', 'amis', 'famille'], interests: ['plage', 'detente', 'culture', 'romantique'], budget: 2, bestMonths: [6, 7, 8, 9, 12, 1, 2], stay: 'long', pitch: 'Stone Town, plages de sable blanc et épices.' },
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
  { key: 'boston', name: 'Boston', country: 'États-Unis', countryCode: 'US', continent: 'north_america', scene: 'boston', travelers: ['famille', 'couple', 'solo'], interests: ['culture', 'musees', 'architecture', 'gastronomie'], budget: 3, bestMonths: [5, 6, 9, 10], stay: 'week-end', pitch: 'Histoire américaine, universités et fruits de mer.' },
  { key: 'neworleans', name: 'La Nouvelle-Orléans', country: 'États-Unis', countryCode: 'US', continent: 'north_america', scene: 'neworleans', travelers: ['amis', 'couple'], interests: ['nightlife', 'gastronomie', 'culture', 'architecture'], budget: 2, bestMonths: [2, 3, 4, 10, 11], stay: 'week-end', pitch: 'Jazz, Quartier français et cuisine cajun.' },
  { key: 'lasvegas', name: 'Las Vegas', country: 'États-Unis', countryCode: 'US', continent: 'north_america', scene: 'lasvegas', travelers: ['amis', 'couple'], interests: ['nightlife', 'tendance', 'aventure', 'nature'], budget: 2, bestMonths: [3, 4, 5, 10, 11], stay: 'week-end', pitch: 'Spectacles, casinos et parcs nationaux à proximité.' },
  { key: 'seattle', name: 'Seattle', country: 'États-Unis', countryCode: 'US', continent: 'north_america', scene: 'seattle', travelers: ['amis', 'couple', 'famille', 'solo'], interests: ['nature', 'gastronomie', 'culture', 'randonnee'], budget: 3, bestMonths: [6, 7, 8, 9], stay: 'week-end', pitch: 'Café, marché de Pike Place et volcans enneigés.' },
  { key: 'vancouver', name: 'Vancouver', country: 'Canada', countryCode: 'CA', continent: 'north_america', scene: 'vancouver', travelers: ['famille', 'couple', 'amis'], interests: ['nature', 'randonnee', 'gastronomie', 'plage'], budget: 3, bestMonths: [6, 7, 8, 9], stay: 'semaine', pitch: 'Ville entre mer et montagnes, Stanley Park.' },
  { key: 'montreal', name: 'Montréal', country: 'Canada', countryCode: 'CA', continent: 'north_america', scene: 'montreal', travelers: ['amis', 'couple', 'famille', 'solo'], interests: ['culture', 'gastronomie', 'nightlife', 'tendance'], budget: 2, bestMonths: [6, 7, 8, 9, 10], stay: 'week-end', pitch: 'Festivals d’été, quartiers vivants et cuisine en français.' },
  { key: 'panama', name: 'Panama', country: 'Panama', countryCode: 'PA', continent: 'north_america', regions: ['caraibes'], scene: 'panama', travelers: ['couple', 'amis', 'solo'], interests: ['culture', 'nature', 'plage', 'aventure'], budget: 2, bestMonths: [12, 1, 2, 3, 4], stay: 'semaine', pitch: 'Casco Viejo, canal et îles San Blas.' },
  // ---------- Amérique du Sud ----------
  { key: 'rio', name: 'Rio de Janeiro', country: 'Brésil', countryCode: 'BR', continent: 'south_america', scene: 'rio', travelers: ['amis', 'couple'], interests: ['plage', 'nightlife', 'nature', 'tendance'], budget: 2, bestMonths: [5, 6, 7, 8, 9, 10], stay: 'semaine', pitch: 'Plages, Pain de Sucre et ambiance festive.' },
  { key: 'buenosaires', name: 'Buenos Aires', country: 'Argentine', countryCode: 'AR', continent: 'south_america', scene: 'buenosaires', travelers: ['couple', 'amis', 'solo'], interests: ['culture', 'gastronomie', 'nightlife', 'musees', 'romantique'], budget: 1, bestMonths: [3, 4, 5, 9, 10, 11], stay: 'semaine', pitch: 'Tango, quartiers colorés et grandes tables.' },
  { key: 'lima', name: 'Lima', country: 'Pérou', countryCode: 'PE', continent: 'south_america', scene: 'lima', travelers: ['amis', 'couple', 'solo'], interests: ['gastronomie', 'culture', 'aventure', 'musees'], budget: 1, bestMonths: [12, 1, 2, 3, 4], stay: 'long', pitch: 'Capitale gastronomique, à 1 h 20 d’avion de Cuzco.' },
  { key: 'cartagena', name: 'Carthagène', country: 'Colombie', countryCode: 'CO', continent: 'south_america', regions: ['caraibes'], scene: 'cartagena', travelers: ['couple', 'amis'], interests: ['culture', 'plage', 'romantique', 'nightlife', 'architecture'], budget: 1, bestMonths: [12, 1, 2, 3, 4], stay: 'semaine', pitch: 'Vieille ville colorée et îles des Caraïbes.' },
  { key: 'cusco', name: 'Cuzco et le Machu Picchu', country: 'Pérou', countryCode: 'PE', continent: 'south_america', scene: 'cusco', travelers: ['amis', 'couple', 'famille', 'solo'], interests: ['culture', 'aventure', 'randonnee', 'nature'], budget: 2, bestMonths: [5, 6, 7, 8, 9], stay: 'long', pitch: 'Ancienne capitale inca, Vallée sacrée et Machu Picchu ; altitude élevée.' },
  // ---------- Océanie ----------
  { key: 'sydney', name: 'Sydney', country: 'Australie', countryCode: 'AU', continent: 'oceania', scene: 'sydney', travelers: ['amis', 'famille', 'couple', 'solo'], interests: ['plage', 'nature', 'culture', 'nightlife'], budget: 3, bestMonths: [10, 11, 12, 1, 2, 3, 4], stay: 'long', pitch: 'Port, plages de surf et balades côtières.' },
  { key: 'melbourne', name: 'Melbourne', country: 'Australie', countryCode: 'AU', continent: 'oceania', scene: 'melbourne', travelers: ['amis', 'couple', 'solo'], interests: ['gastronomie', 'musees', 'tendance', 'culture'], budget: 3, bestMonths: [10, 11, 12, 1, 2, 3, 4], stay: 'semaine', pitch: 'Cafés, ruelles street art et Great Ocean Road.' },
  { key: 'auckland', name: 'Auckland', country: 'Nouvelle-Zélande', countryCode: 'NZ', continent: 'oceania', scene: 'auckland', travelers: ['famille', 'couple', 'amis', 'solo'], interests: ['nature', 'randonnee', 'aventure', 'plage'], budget: 3, bestMonths: [11, 12, 1, 2, 3, 4], stay: 'long', pitch: 'Port, volcans et point de départ d’un road trip néo-zélandais.' },
];

// ---------- Road trips : villes du catalogue reliées entre elles ----------
// Durées de trajet indicatives (ordre de grandeur, à vérifier avant de réserver).

export type LegMode = 'train' | 'car' | 'plane' | 'boat' | 'bus';
export interface RoadTrip {
  key: string;
  name: string;
  stops: string[];                          // clés de DESTINATIONS, dans l'ordre
  legs: { mode: LegMode; time: string }[];  // trajet entre l'étape i et i+1
  days: string;                             // durée conseillée
  pitch: string;
}

export const ROAD_TRIPS: RoadTrip[] = [
  // Europe
  { key: 'france-nord-sud', name: 'De Paris à la Méditerranée', stops: ['paris', 'lyon', 'marseille', 'nice'], legs: [{ mode: 'train', time: '2 h' }, { mode: 'train', time: '1 h 45' }, { mode: 'train', time: '2 h 40' }], days: '7 à 10 jours', pitch: 'Capitale, gastronomie lyonnaise, calanques et Côte d’Azur.' },
  { key: 'france-est-ouest', name: 'Strasbourg, Paris et Bordeaux', stops: ['strasbourg', 'paris', 'bordeaux'], legs: [{ mode: 'train', time: '1 h 50' }, { mode: 'train', time: '2 h 10' }], days: '6 à 8 jours', pitch: 'Alsace, Paris et vignobles bordelais en TGV.' },
  { key: 'espagne-sud', name: 'Andalousie et côte du Levant', stops: ['seville', 'granada', 'valencia', 'barcelona'], legs: [{ mode: 'car', time: '3 h' }, { mode: 'car', time: '5 h' }, { mode: 'train', time: '3 h' }], days: '10 à 12 jours', pitch: 'Patios, Alhambra, paella et Gaudí.' },
  { key: 'iberie', name: 'Lisbonne, Alentejo et Séville', stops: ['lisbon', 'evora', 'seville'], legs: [{ mode: 'car', time: '1 h 30' }, { mode: 'car', time: '3 h 30' }], days: '7 à 9 jours', pitch: 'Du Tage à l’Andalousie en traversant l’Alentejo.' },
  { key: 'portugal-atlantique', name: 'Portugal atlantique', stops: ['aveiro', 'nazare', 'peniche', 'ericeira', 'lisbon'], legs: [{ mode: 'car', time: '1 h 45' }, { mode: 'car', time: '50 min' }, { mode: 'car', time: '1 h' }, { mode: 'car', time: '45 min' }], days: '7 à 10 jours', pitch: 'Canaux d’Aveiro, vagues de Nazaré, spots de surf et arrivée à Lisbonne.' },
  { key: 'provence', name: 'Provence des Papes aux Arènes', stops: ['avignon', 'saintremy', 'baux', 'arles'], legs: [{ mode: 'car', time: '30 min' }, { mode: 'car', time: '20 min' }, { mode: 'car', time: '30 min' }], days: '5 à 7 jours', pitch: 'Palais des Papes, marchés, villages perchés et arènes romaines.' },
  { key: 'toscane', name: 'Toscane des remparts aux vignes', stops: ['lucca', 'sangimignano', 'siena', 'montepulciano'], legs: [{ mode: 'car', time: '1 h 30' }, { mode: 'car', time: '45 min' }, { mode: 'car', time: '1 h 15' }], days: '6 à 8 jours', pitch: 'Remparts de Lucques, tours de San Gimignano, Sienne et vins du Val d’Orcia.' },
  { key: 'pouilles', name: 'Les Pouilles en bord de mer', stops: ['bari', 'polignano', 'monopoli', 'ostuni'], legs: [{ mode: 'train', time: '30 min' }, { mode: 'train', time: '10 min' }, { mode: 'car', time: '30 min' }], days: '5 à 7 jours', pitch: 'Vieille ville de Bari, criques de Polignano et ville blanche d’Ostuni.' },
  { key: 'andalousie-cote', name: 'Costa de la Luz et Costa del Sol', stops: ['cadiz', 'vejer', 'tarifa', 'estepona'], legs: [{ mode: 'car', time: '50 min' }, { mode: 'car', time: '40 min' }, { mode: 'car', time: '1 h 15' }], days: '6 à 8 jours', pitch: 'Cadix, villages blancs, kitesurf à Tarifa et ruelles fleuries d’Estepona.' },
  { key: 'bretagne-nord', name: 'Côte d’Émeraude', stops: ['saintmalo', 'cancale', 'dinan', 'frehel'], legs: [{ mode: 'car', time: '25 min' }, { mode: 'car', time: '35 min' }, { mode: 'car', time: '45 min' }], days: '4 à 6 jours', pitch: 'Remparts de Saint-Malo, huîtres de Cancale, Dinan médiévale et falaises du cap Fréhel.' },
  { key: 'loire', name: 'Châteaux de la Loire', stops: ['blois', 'cheverny', 'chambord', 'beaugency'], legs: [{ mode: 'car', time: '20 min' }, { mode: 'car', time: '25 min' }, { mode: 'car', time: '30 min' }], days: '3 à 5 jours', pitch: 'Quatre étapes proches, faciles aussi à vélo le long de la Loire.' },
  { key: 'cornouailles', name: 'Cornouailles côté sud', stops: ['fowey', 'mevagissey', 'falmouth', 'stives'], legs: [{ mode: 'car', time: '30 min' }, { mode: 'car', time: '1 h' }, { mode: 'car', time: '50 min' }], days: '6 à 8 jours', pitch: 'Ports de pêche, château Tudor et plages turquoise de Saint Ives.' },
  { key: 'irlande-ouest', name: 'Ouest irlandais', stops: ['galway', 'doolin', 'moher', 'lahinch'], legs: [{ mode: 'car', time: '1 h 30' }, { mode: 'car', time: '15 min' }, { mode: 'car', time: '20 min' }], days: '4 à 6 jours', pitch: 'Pubs de Galway, musique de Doolin, falaises de Moher et surf à Lahinch.' },
  { key: 'islande-sud', name: 'Sud de l’Islande', stops: ['reykjavik', 'selfoss', 'seljalandsfoss', 'skogafoss', 'vik'], legs: [{ mode: 'car', time: '50 min' }, { mode: 'car', time: '1 h' }, { mode: 'car', time: '30 min' }, { mode: 'car', time: '30 min' }], days: '4 à 6 jours', pitch: 'Cascades, glaciers et plage noire le long de la route 1.' },
  { key: 'italie', name: 'Venise, Rome et Naples', stops: ['venice', 'rome', 'naples'], legs: [{ mode: 'train', time: '4 h' }, { mode: 'train', time: '1 h 10' }], days: '8 à 10 jours', pitch: 'Canaux, Antiquité et côte amalfitaine.' },
  { key: 'adriatique', name: 'Slovénie et côte croate', stops: ['ljubljana', 'split', 'dubrovnik'], legs: [{ mode: 'car', time: '5 h' }, { mode: 'car', time: '3 h' }], days: '8 à 10 jours', pitch: 'Lacs alpins puis villes fortifiées au bord de l’Adriatique.' },
  { key: 'alpes', name: 'Lucerne, Munich et Salzbourg', stops: ['lucerne', 'munich', 'salzburg'], legs: [{ mode: 'train', time: '4 h 30' }, { mode: 'train', time: '1 h 30' }], days: '7 à 9 jours', pitch: 'Lacs, brasseries bavaroises et ville de Mozart.' },
  { key: 'benelux', name: 'Londres, Bruxelles et Amsterdam', stops: ['london', 'brussels', 'amsterdam'], legs: [{ mode: 'train', time: '2 h' }, { mode: 'train', time: '2 h' }], days: '6 à 8 jours', pitch: 'Trois capitales reliées par le train.' },
  { key: 'norvege', name: 'Norvège des fjords au Grand Nord', stops: ['oslo', 'bergen', 'tromso'], legs: [{ mode: 'train', time: '7 h' }, { mode: 'plane', time: '2 h' }], days: '9 à 12 jours', pitch: 'Ligne de train panoramique, fjords puis aurores ou soleil de minuit.' },
  { key: 'baltique', name: 'Helsinki et Tallinn', stops: ['helsinki', 'tallinn'], legs: [{ mode: 'boat', time: '2 h' }], days: '4 à 6 jours', pitch: 'Design finlandais et vieille ville médiévale, en ferry.' },
  // Asie et Moyen-Orient
  { key: 'japon', name: 'Tokyo, Hakone, Kyoto et Osaka', stops: ['tokyo', 'hakone', 'kyoto', 'osaka'], legs: [{ mode: 'train', time: '1 h 30' }, { mode: 'train', time: '2 h 30' }, { mode: 'train', time: '30 min' }], days: '10 à 14 jours', pitch: 'Le grand classique en train, avec une nuit en onsen face au mont Fuji.' },
  { key: 'thailande', name: 'Bangkok, le Nord et Krabi', stops: ['bangkok', 'ayutthaya', 'chiangmai', 'krabi'], legs: [{ mode: 'train', time: '1 h 30' }, { mode: 'train', time: '10 h (train de nuit)' }, { mode: 'plane', time: '2 h' }], days: '12 à 16 jours', pitch: 'Temples de Bangkok et d’Ayutthaya, montagnes du Nord puis plages de Krabi.' },
  { key: 'coree', name: 'La Corée du Sud de Séoul à Busan', stops: ['seoul', 'jeonju', 'gyeongju', 'busan'], legs: [{ mode: 'train', time: '1 h 40' }, { mode: 'bus', time: '3 h' }, { mode: 'train', time: '30 min' }], days: '8 à 10 jours', pitch: 'Palais de Séoul, hanoks de Jeonju, trésors de Gyeongju et plages de Busan.' },
  { key: 'vietnam', name: 'Le Vietnam du nord au sud', stops: ['hanoi', 'hue', 'hoian', 'saigon'], legs: [{ mode: 'plane', time: '1 h 10' }, { mode: 'car', time: '3 h' }, { mode: 'plane', time: '1 h 20' }], days: '12 à 16 jours', pitch: 'Hanoï, citadelle de Hué, lanternes de Hoi An et effervescence de Saïgon.' },
  { key: 'perle-delta', name: 'Hong Kong et Macao', stops: ['hongkong', 'macau'], legs: [{ mode: 'boat', time: '1 h' }], days: '5 à 7 jours', pitch: 'Gratte-ciel puis héritage portugais, en ferry.' },
  { key: 'indochine', name: 'Bangkok, Angkor et Hanoï', stops: ['bangkok', 'siemreap', 'hanoi'], legs: [{ mode: 'plane', time: '1 h' }, { mode: 'plane', time: '1 h 45' }], days: '12 à 16 jours', pitch: 'Street food, temples d’Angkor et vieux quartier de Hanoï.' },
  { key: 'rajasthan', name: 'Taj Mahal et Jaipur', stops: ['taj', 'jaipur'], legs: [{ mode: 'car', time: '4 h' }], days: '6 à 8 jours', pitch: 'Une partie du « Triangle d’or » du Nord de l’Inde.' },
  { key: 'golfe', name: 'Dubaï, Abou Dabi et Doha', stops: ['dubai', 'abudhabi', 'doha'], legs: [{ mode: 'car', time: '1 h 30' }, { mode: 'plane', time: '1 h 10' }], days: '6 à 8 jours', pitch: 'Soleil d’hiver, musées et architecture.' },
  // Amériques
  { key: 'cote-est', name: 'Boston, New York et Washington', stops: ['boston', 'newyork', 'washington'], legs: [{ mode: 'train', time: '4 h' }, { mode: 'train', time: '3 h' }], days: '9 à 12 jours', pitch: 'La côte Est en train, de l’histoire aux musées.' },
  { key: 'californie', name: 'Californie et Las Vegas', stops: ['sanfrancisco', 'losangeles', 'lasvegas'], legs: [{ mode: 'car', time: '6 h (9 h par la côte)' }, { mode: 'car', time: '4 h' }], days: '10 à 14 jours', pitch: 'Route côtière, plages puis désert.' },
  { key: 'cote-californienne', name: 'Côte californienne par la Highway 1', stops: ['sanfrancisco', 'monterey', 'carmel', 'bigsur', 'santabarbara', 'losangeles'], legs: [{ mode: 'car', time: '2 h' }, { mode: 'car', time: '15 min' }, { mode: 'car', time: '45 min' }, { mode: 'car', time: '4 h 30' }, { mode: 'car', time: '1 h 45' }], days: '8 à 12 jours', pitch: 'La route mythique du Pacifique, de San Francisco à Los Angeles.' },
  { key: 'rocheuses', name: 'Rocheuses canadiennes', stops: ['canmore', 'banff', 'lakelouise', 'jasper'], legs: [{ mode: 'car', time: '20 min' }, { mode: 'car', time: '45 min' }, { mode: 'car', time: '3 h 30 (promenade des Glaciers)' }], days: '7 à 10 jours', pitch: 'Montagnes, lacs turquoise et la promenade des Glaciers jusqu’à Jasper.' },
  { key: 'route66', name: 'Route 66 en Arizona', stops: ['holbrook', 'winslow', 'flagstaff', 'williams'], legs: [{ mode: 'car', time: '35 min' }, { mode: 'car', time: '1 h' }, { mode: 'car', time: '35 min' }], days: '4 à 6 jours', pitch: 'Motels rétro, néons et Grand Canyon à 1 h de Williams.' },
  { key: 'pacifique-nord', name: 'Seattle, Vancouver et les Rocheuses', stops: ['seattle', 'vancouver', 'canada'], legs: [{ mode: 'car', time: '3 h' }, { mode: 'car', time: '9 h (en 2 jours)' }], days: '10 à 14 jours', pitch: 'Villes entre mer et montagnes, puis lacs turquoise.' },
  { key: 'quebec', name: 'Montréal et Québec', stops: ['montreal', 'quebec'], legs: [{ mode: 'train', time: '3 h' }], days: '6 à 8 jours', pitch: 'Le Québec en français, été comme hiver.' },
  { key: 'perou', name: 'Lima et Cuzco', stops: ['lima', 'cusco'], legs: [{ mode: 'plane', time: '1 h 20' }], days: '10 à 14 jours', pitch: 'Gastronomie liménienne puis Vallée sacrée et Machu Picchu.' },
  { key: 'caraibes', name: 'Carthagène et Panama', stops: ['cartagena', 'panama'], legs: [{ mode: 'plane', time: '1 h 15' }], days: '8 à 10 jours', pitch: 'Deux vieilles villes coloniales et les îles San Blas.' },
  { key: 'amerique-sud', name: 'Buenos Aires et Rio', stops: ['buenosaires', 'rio'], legs: [{ mode: 'plane', time: '3 h' }], days: '10 à 14 jours', pitch: 'Tango puis plages de Rio.' },
  // Océanie
  { key: 'oceanie', name: 'Melbourne, Sydney et Auckland', stops: ['melbourne', 'sydney', 'auckland'], legs: [{ mode: 'plane', time: '1 h 30' }, { mode: 'plane', time: '3 h' }], days: '15 à 21 jours', pitch: 'Deux grandes villes australiennes puis la Nouvelle-Zélande.' },
];

const BY_KEY = new Map<string, Destination>();
export function destinationByKey(key: string): Destination | undefined {
  if (!BY_KEY.size) for (const d of DESTINATIONS) BY_KEY.set(d.key, d);
  return BY_KEY.get(key);
}
export const LEG_LABEL: Record<LegMode, string> = { train: '🚆 Train', car: '🚗 Voiture', plane: '✈️ Avion', boat: '⛴️ Bateau', bus: '🚌 Bus' };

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
  [/nature|paysage|parc|foret|lac\b|faune|animaux|volcan|aurore|glacier|fjord/, 'nature'],
  [/rando|randonnee|trek|marche|montagne/, 'randonnee'],
  [/gastro|manger|cuisine|food|street food|restaurant|resto|vin\b|tapas/, 'gastronomie'],
  [/shopping|boutique|mode|achats|souk|marche aux puces/, 'shopping'],
  [/\bfete|\bsoiree|\bnuit|\bbars?\b|\bclub|\bsortir|\bnightlife/, 'nightlife'],
  [/detente|repos|reposer|zen|calme|spa|bien etre|farniente/, 'detente'],
  [/aventure|sensation|safari|desert/, 'aventure'],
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
  'Road trip en Europe',
];

const ROAD_WORDS = /road ?trip|roadtrip|circuit|itinerant|plusieurs villes|plusieurs pays|combiner|en train|tour d/;

/** Durée d'un trajet en heures, lue dans « 2 h 15 », « 30 min », « 6 h (9 h par la côte) ». */
export function legHours(l: { time: string }): number {
  const m = l.time.match(/(\d+)\s*h(?:\s*(\d+))?/);
  if (m) return Number(m[1]) + (m[2] ? Number(m[2]) / 60 : 0);
  const mn = l.time.match(/(\d+)\s*min/);
  return mn ? Number(mn[1]) / 60 : 0;
}

export interface RoadTripFilter { force?: boolean; maxCarHours?: number | null; allowPlane?: boolean }

/** Le road trip respecte-t-il les contraintes (voiture pas trop longue, avion accepté ou non) ? */
export function tripFits(trip: RoadTrip, f: RoadTripFilter) {
  return trip.legs.every((l) => (f.allowPlane === false && l.mode === 'plane' ? false
    : f.maxCarHours && (l.mode === 'car' || l.mode === 'bus') ? legHours(l) <= f.maxCarHours : true));
}

/** Road trips qui correspondent : demandés explicitement (« road trip en Europe »), contenant une ville citée,
 *  ou tous (force) quand on est en mode road trip. */
export function suggestRoadTrips(query: string, limit = 3, f: RoadTripFilter = {}): { trip: RoadTrip; score: number }[] {
  const t = ` ${norm(query)} `;
  const c = parseQuery(query);
  const wants = f.force || ROAD_WORDS.test(t);
  const named = DESTINATIONS.filter((d) => t.includes(norm(d.name)) || t.includes(norm(d.country)) || t.includes(` ${norm(d.key)} `));
  if (!wants && !named.length) return [];
  const out: { trip: RoadTrip; score: number }[] = [];
  for (const trip of ROAD_TRIPS) {
    if (!tripFits(trip, f)) continue;
    const ds = trip.stops.map(destinationByKey).filter((d): d is Destination => !!d);
    if (named.length && !ds.some((d) => named.includes(d))) continue;
    if (c.continents.length && !ds.some((d) => c.continents.includes(d.continent))) continue;
    if (c.regions.length && !ds.some((d) => c.regions.some((r) => d.regions?.includes(r)))) continue;
    let score = named.length ? 10 * ds.filter((d) => named.includes(d)).length : 0;
    for (const i of c.interests) if (ds.some((d) => d.interests.includes(i))) score += 2;
    for (const tr of c.travelers) if (ds.every((d) => d.travelers.includes(tr))) score += 2;
    if (c.budget === 1) score += ds.filter((d) => d.budget === 1).length - ds.filter((d) => d.budget === 3).length;
    if (c.months.length) score += ds.filter((d) => c.months.some((m) => d.bestMonths.includes(m))).length;
    if (/\btrain\b/.test(t) && trip.legs.every((l) => l.mode === 'train' || l.mode === 'boat')) score += 3;
    // Familles : trajets courts favorisés.
    if (c.travelers.includes('famille')) score -= Math.max(0, Math.max(...trip.legs.map(legHours)) - 3);
    out.push({ trip, score });
  }
  out.sort((a, b) => b.score - a.score || a.trip.name.localeCompare(b.trip.name, 'fr'));
  return out.slice(0, limit);
}
