import * as Crypto from 'expo-crypto';
import { parsePhoneNumberFromString, type CountryCode } from 'libphonenumber-js/min';
import { Platform } from 'react-native';
import { supabase } from './supabase';

// Suggestions d'amis à partir des contacts du téléphone.
// Les numéros restent sur le téléphone : seule leur empreinte (SHA-256 du numéro international)
// est envoyée, et le serveur ne répond que par les membres qui ont accepté d'être trouvés.

export interface Suggestion { id: string; display_name: string; username: string | null; avatar_path: string | null; is_creator: boolean; trips_count?: number; fromContacts?: boolean }

/** Numéro au format international (+33612345678), ou null s'il n'est pas valide. */
export function normalizePhone(raw: string, defaultCountry: CountryCode = 'FR'): string | null {
  const p = parsePhoneNumberFromString(raw.trim(), defaultCountry);
  return p && p.isValid() ? p.number : null;
}

export async function phoneHash(e164: string): Promise<string> {
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, e164);
}

/** Mon numéro (empreinte seulement) et mon choix d'être trouvé par mes contacts. */
export async function saveMyPhone(raw: string | null, findable: boolean): Promise<void> {
  let sha: string | null = null;
  if (raw && raw.trim()) {
    const e164 = normalizePhone(raw);
    if (!e164) throw new Error('Numéro de téléphone invalide.');
    sha = await phoneHash(e164);
  }
  const { error } = await supabase.rpc('set_my_phone', { p_sha: sha, p_findable: findable });
  if (error) throw new Error(error.message);
}

export async function setFindable(findable: boolean): Promise<void> {
  const { error } = await supabase.rpc('set_phone_findable', { p_findable: findable });
  if (error) throw new Error(error.message);
}

export async function myPhoneSettings(me: string): Promise<{ hasPhone: boolean; findable: boolean }> {
  const { data } = await supabase.from('private_profile_info').select('phone_hash, findable_by_phone').eq('id', me).maybeSingle();
  return { hasPhone: !!data?.phone_hash, findable: !!data?.findable_by_phone };
}

export const contactsAvailable = Platform.OS !== 'web';

/** Lit les contacts (avec accord), calcule les empreintes sur le téléphone, retrouve les membres. */
export async function suggestionsFromContacts(): Promise<Suggestion[] | 'denied' | 'unavailable'> {
  if (!contactsAvailable) return 'unavailable';
  const Contacts = await import('expo-contacts');
  const perm = await Contacts.requestPermissionsAsync();
  if (!perm.granted) return 'denied';
  const all = await Contacts.Contact.getAllDetails([Contacts.ContactField.PHONES] as const);
  const numbers = new Set<string>();
  for (const c of all) for (const ph of (c.phones ?? []) as { number?: string | null }[]) {
    const e164 = ph.number ? normalizePhone(ph.number) : null;
    if (e164) numbers.add(e164);
    if (numbers.size >= 2000) break;
  }
  if (!numbers.size) return [];
  const hashes = await Promise.all([...numbers].map(phoneHash));
  const { data, error } = await supabase.rpc('match_contact_hashes', { hashes });
  if (error) throw new Error(error.message);
  return ((data ?? []) as Suggestion[]).map((s) => ({ ...s, fromContacts: true }));
}

/** Voyageurs publics actifs que je ne suis pas encore. */
export async function suggestedPeople(limit = 12): Promise<Suggestion[]> {
  const { data } = await supabase.rpc('suggest_people', { max_results: limit });
  return (data ?? []) as Suggestion[];
}
