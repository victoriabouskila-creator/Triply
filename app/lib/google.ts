import { supabase } from './supabase';

// Lieux et carte Google, via la fonction serveur « google-places » (la clé serveur ne quitte jamais Supabase).
// Si Google n'est pas encore configuré, tout retombe sur Mapbox.

export interface GoogleConfig { configured: boolean; mapKey: string | null }
let config: Promise<GoogleConfig> | null = null;

export function googleConfig(): Promise<GoogleConfig> {
  if (!config) {
    config = supabase.functions.invoke('google-places', { body: { action: 'config' } })
      .then(({ data }) => ({ configured: !!data?.configured, mapKey: (data?.mapKey as string) ?? null }))
      .catch(() => ({ configured: false, mapKey: null }));
    // Réessayer plus tard si la réponse est négative (clés ajoutées entre-temps).
    config.then((c) => { if (!c.configured) setTimeout(() => { config = null; }, 60000); });
  }
  return config;
}

export interface GoogleItem { name: string; address?: string | null; city?: string | null; cc?: string | null; near?: { lat: number; lng: number } | null; kind?: 'place' | 'city' }
export interface GoogleResult { found: boolean; place_id?: string | null; google_id?: string; lat?: number; lng?: number; address?: string | null; limited?: boolean }

// Regroupe les demandes faites au même moment en un seul appel (25 lieux maximum).
let queue: { item: GoogleItem; resolve: (r: GoogleResult | null) => void }[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;

async function flush() {
  timer = null;
  const batch = queue.splice(0, 25);
  if (queue.length) timer = setTimeout(flush, 0);
  if (!batch.length) return;
  try {
    const { data } = await supabase.functions.invoke('google-places', {
      body: { action: 'resolve', items: batch.map((b, i) => ({ key: String(i), ...b.item })) },
    });
    const byKey = new Map(((data?.results ?? []) as (GoogleResult & { key: string })[]).map((r) => [r.key, r]));
    batch.forEach((b, i) => b.resolve(data?.configured === false ? null : byKey.get(String(i)) ?? { found: false }));
  } catch {
    batch.forEach((b) => b.resolve(null));
  }
}

/** null = Google indisponible (on utilise Mapbox) ; { found: false } = lieu introuvable. */
export function resolveGoogle(item: GoogleItem): Promise<GoogleResult | null> {
  return new Promise((resolve) => {
    queue.push({ item, resolve });
    if (!timer) timer = setTimeout(flush, 60);
  });
}
