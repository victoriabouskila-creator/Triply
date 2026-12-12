export type Visibility = 'public' | 'friends' | 'private';
export type TripStatus = 'draft' | 'planned' | 'archived';
export type Continent =
  | 'europe' | 'asia' | 'africa' | 'north_america' | 'south_america' | 'oceania' | 'antarctica';

export interface Profile {
  id: string;
  username: string;
  display_name: string;
  bio: string | null;
  avatar_path: string | null;
  is_private: boolean;
  is_creator?: boolean;
  updated_at: string;
}

export interface Country {
  code: string;
  name_fr: string;
  continent: Continent;
}

export interface TripStop {
  id: string;
  trip_id: string;
  position: number;
  label: string;
  country_code: string;
  lat?: number | null;
  lng?: number | null;
  arrive_on: string | null;
  leave_on: string | null;
  transport_to_next?: 'plane' | 'car' | 'train' | 'bus' | 'boat' | 'walk' | null;
  /** Tous les transports vers l'étape suivante, dans l'ordre (ex. avion puis bateau). */
  transports_to_next?: string[] | null;
}

export interface Trip {
  /** Image FriendTrip retirée par le voyageur : ses photos passent en premier. */
  hide_scene?: boolean;
  id: string;
  owner_id: string;
  title: string;
  summary: string | null;
  start_date: string | null;
  end_date: string | null;
  date_flexibility?: string | null;
  preferences?: { interests?: string[] } | null;
  visibility: Visibility;
  status: TripStatus;
  kind?: 'future' | 'past';
  cover_path: string | null;
  cover_source: 'auto' | 'user';
  created_at: string;
  rating?: number | null;
  review?: string | null;
  pros?: string | null;
  cons?: string | null;
  reviewed_at?: string | null;
  trip_stops?: TripStop[];
  owner?: Pick<Profile, 'id' | 'username' | 'display_name' | 'avatar_path' | 'updated_at' | 'is_creator'>;
}

export interface Post {
  id: string;
  author_id: string;
  trip_id: string | null;
  body: string;
  visibility: Visibility;
  created_at: string;
  author?: Pick<Profile, 'id' | 'username' | 'display_name' | 'avatar_path' | 'updated_at'>;
}

export type TripPhase = 'draft' | 'upcoming' | 'ongoing' | 'past';

export function tripPhase(t: Pick<Trip, 'status' | 'start_date' | 'end_date' | 'kind'>, today = new Date()): TripPhase {
  if (t.status === 'draft') return 'draft';
  if (t.kind === 'past') return 'past';
  // date du jour en heure LOCALE (pas UTC)
  const d = new Date(today.getTime() - today.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  if (t.start_date && d < t.start_date) return 'upcoming';
  if (t.end_date && d > t.end_date) return 'past';
  if (t.start_date && d >= t.start_date) return 'ongoing';
  return 'upcoming';
}

/** Voyage terminé, pas encore noté : l'appli propose de donner son avis. */
export function needsReview(t: Pick<Trip, 'status' | 'start_date' | 'end_date' | 'kind' | 'reviewed_at'>) {
  return !t.reviewed_at && t.status !== 'draft' && tripPhase(t) === 'past';
}

export const PROFILE_FIELDS = 'id, username, display_name, bio, avatar_path, is_private, is_creator, updated_at';
