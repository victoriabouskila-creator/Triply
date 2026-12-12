// Idées éditoriales FriendTrip : des pistes, pas des données vérifiées.
// Aucun prix, horaire ni disponibilité ici : tout est à confirmer sur le site du lieu avant de partir.
// Les intérêts correspondent aux choix du questionnaire (TripQuestionnaire).

export type IdeaSlot = 'morning' | 'lunch' | 'afternoon' | 'dinner' | 'evening';

export interface Idea {
  title: string;
  interests: string[];
  slot: IdeaSlot;
  note: string;
}

const normalize = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

const CITIES: Record<string, Idea[]> = {
  rome: [
    { title: 'Colisée et Forum romain', interests: ['Culture et monuments'], slot: 'morning', note: 'Créneaux à réserver à l’avance.' },
    { title: 'Brunch dans le quartier Monti', interests: ['Brunchs et cafés', 'Expériences authentiques'], slot: 'lunch', note: 'Petites adresses de quartier.' },
    { title: 'Balade au Janicule', interests: ['Nature', 'Détente'], slot: 'afternoon', note: 'Belle vue sur la ville.' },
    { title: 'Dîner en trattoria à Trastevere', interests: ['Gastronomie', 'Expériences authentiques'], slot: 'dinner', note: 'Quartier animé le soir.' },
    { title: 'Rooftop au coucher du soleil', interests: ['Lieux tendance', 'Luxe'], slot: 'evening', note: 'Choisir une adresse aux avis récents.' },
    { title: 'Shopping via del Corso', interests: ['Shopping'], slot: 'afternoon', note: 'Grandes enseignes et boutiques.' },
  ],
  londres: [
    { title: 'Tower Bridge et Tower of London', interests: ['Culture et monuments'], slot: 'morning', note: 'Billets à réserver en ligne.' },
    { title: 'Brunch à Marylebone', interests: ['Brunchs et cafés'], slot: 'lunch', note: 'Quartier de cafés et de boutiques.' },
    { title: 'Marché de Borough Market', interests: ['Gastronomie', 'Expériences authentiques'], slot: 'lunch', note: 'Marché couvert, très fréquenté le week-end.' },
    { title: 'Shopping à Covent Garden et Carnaby', interests: ['Shopping'], slot: 'afternoon', note: 'Boutiques et marques.' },
    { title: 'Sky Garden', interests: ['Lieux tendance', 'Expériences authentiques'], slot: 'evening', note: 'Réservation conseillée.' },
    { title: 'Spectacle dans le West End', interests: ['Vie nocturne', 'Culture et monuments'], slot: 'evening', note: 'Places à réserver à l’avance.' },
  ],
  paris: [
    { title: 'Brunch dans le Marais', interests: ['Brunchs et cafés'], slot: 'morning', note: 'Nombreuses adresses dans le quartier.' },
    { title: 'Montmartre et le Sacré-Cœur', interests: ['Culture et monuments', 'Expériences authentiques'], slot: 'morning', note: 'Prévoir de la marche.' },
    { title: 'Balade au canal Saint-Martin', interests: ['Détente', 'Lieux tendance'], slot: 'afternoon', note: 'Idéal pour flâner.' },
    { title: 'Dîner en bistrot', interests: ['Gastronomie'], slot: 'dinner', note: 'Réserver à l’avance.' },
    { title: 'Croisière sur la Seine au coucher du soleil', interests: ['Luxe', 'Expériences authentiques'], slot: 'evening', note: 'Horaires selon la saison.' },
    { title: 'Shopping rue du Faubourg-Saint-Honoré', interests: ['Shopping', 'Luxe'], slot: 'afternoon', note: 'Boutiques de luxe.' },
  ],
  lisbonne: [
    { title: 'Tram 28 et quartier de l’Alfama', interests: ['Culture et monuments', 'Expériences authentiques'], slot: 'morning', note: 'Tram très fréquenté, mieux tôt le matin.' },
    { title: 'Pastéis de Belém', interests: ['Gastronomie'], slot: 'afternoon', note: 'Pâtisserie historique.' },
    { title: 'Miradouros au coucher du soleil', interests: ['Lieux tendance', 'Détente'], slot: 'evening', note: 'Plusieurs belvédères dans la ville.' },
    { title: 'Excursion à Cascais', interests: ['Nature', 'Détente'], slot: 'afternoon', note: 'Train depuis Lisbonne, plage.' },
    { title: 'Fado au Bairro Alto', interests: ['Vie nocturne', 'Expériences authentiques'], slot: 'evening', note: 'Restaurants avec fado, réserver.' },
  ],
  barcelone: [
    { title: 'Sagrada Família', interests: ['Culture et monuments'], slot: 'morning', note: 'Billets horaires à réserver.' },
    { title: 'Parc Güell', interests: ['Nature', 'Culture et monuments'], slot: 'afternoon', note: 'Billet horaire obligatoire.' },
    { title: 'Brunch à Gràcia', interests: ['Brunchs et cafés', 'Expériences authentiques'], slot: 'morning', note: 'Quartier de petites places et de cafés.' },
    { title: 'Plage de la Barceloneta', interests: ['Détente', 'Sport'], slot: 'afternoon', note: 'Plage proche du centre.' },
    { title: 'Tapas dans le Born', interests: ['Gastronomie', 'Vie nocturne'], slot: 'dinner', note: 'Quartier animé le soir.' },
  ],
  'new york': [
    { title: 'Central Park à vélo', interests: ['Nature', 'Sport'], slot: 'morning', note: 'Location de vélos dans le parc.' },
    { title: 'Brunch à West Village', interests: ['Brunchs et cafés'], slot: 'lunch', note: 'Quartier de cafés.' },
    { title: 'Shopping à SoHo', interests: ['Shopping', 'Lieux tendance'], slot: 'afternoon', note: 'Boutiques et galeries.' },
    { title: 'Top of the Rock', interests: ['Lieux tendance', 'Culture et monuments'], slot: 'evening', note: 'Billet horaire à réserver.' },
    { title: 'Comédie musicale à Broadway', interests: ['Vie nocturne', 'Culture et monuments'], slot: 'evening', note: 'Places à réserver à l’avance.' },
  ],
  tokyo: [
    { title: 'Sanctuaire Meiji', interests: ['Expériences authentiques', 'Nature'], slot: 'morning', note: 'Grand parc et sanctuaire.' },
    { title: 'Marché extérieur de Tsukiji', interests: ['Gastronomie', 'Expériences authentiques'], slot: 'lunch', note: 'Street food et poissonneries.' },
    { title: 'Shibuya et Harajuku', interests: ['Lieux tendance', 'Shopping'], slot: 'afternoon', note: 'Mode et quartiers animés.' },
    { title: 'Shimokitazawa', interests: ['Shopping', 'Brunchs et cafés'], slot: 'afternoon', note: 'Friperies et petits cafés.' },
    { title: 'Golden Gai', interests: ['Vie nocturne', 'Expériences authentiques'], slot: 'evening', note: 'Petits bars, certains acceptent peu de monde.' },
  ],
  bali: [
    { title: 'Rizières de Tegallalang à Ubud', interests: ['Nature', 'Expériences authentiques'], slot: 'morning', note: 'Mieux tôt pour éviter la foule.' },
    { title: 'Temple de Tanah Lot', interests: ['Culture et monuments'], slot: 'afternoon', note: 'Coucher du soleil sur le temple.' },
    { title: 'Cuisine balinaise dans un warung', interests: ['Gastronomie', 'Petits budgets'], slot: 'lunch', note: 'Petites adresses locales.' },
    { title: 'Plage et club à Seminyak', interests: ['Vie nocturne', 'Détente'], slot: 'evening', note: 'Quartier de plage animé.' },
  ],
};

// Idées d'une étape, avec les intérêts du voyage en premier.
export function ideasFor(stopLabel: string, interests: string[] = []): { city: string; ideas: Idea[] } | null {
  const key = normalize(stopLabel);
  const city = Object.keys(CITIES).find((c) => key.includes(c));
  if (!city) return null;
  const ideas = [...CITIES[city]].sort((a, b) => {
    const score = (i: Idea) => i.interests.filter((x) => interests.includes(x)).length;
    return score(b) - score(a);
  });
  return { city: stopLabel.trim(), ideas };
}
