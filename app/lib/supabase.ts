import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from './publicConfig';

// Un fichier .env peut remplacer ces valeurs (ex. projet de test) ; sinon on utilise le projet FriendTrip.
const url = process.env.EXPO_PUBLIC_SUPABASE_URL || SUPABASE_URL;
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || SUPABASE_PUBLISHABLE_KEY;

export const isConfigured = Boolean(url && anonKey && !url.includes('VOTRE-PROJET'));

// La clé "anon" est publique par conception : la sécurité repose sur les règles
// RLS de la base (voir supabase/migrations). Aucune clé secrète dans l'app.
export const supabase = createClient(url ?? 'http://localhost', anonKey ?? 'missing', {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: Platform.OS === 'web',
  },
});

// Rafraîchit la session uniquement quand l'app est au premier plan.
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}
