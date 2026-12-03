import { createClient } from 'npm:@supabase/supabase-js@2';

// Lieux Google (Places API New). Clé serveur dans les secrets Supabase : GOOGLE_PLACES_KEY.
// Clé de la carte (restreinte aux sites Triply) : GOOGLE_MAPS_BROWSER_KEY, renvoyée à l'appli (elle est publique par nature).
//
// Conditions Google : l'identifiant de lieu se garde sans limite ; la position est gardée au plus 30 jours
// (colonne coords_at), puis redemandée. Les résultats s'affichent sur une carte Google.
//
// Coûts maîtrisés :
//  - recherche par texte en « identifiants seulement » (gratuite et illimitée chez Google) ;
//  - détails « Essentials » (position, adresse) : 10 000 gratuits par mois → plafond Triply à 9 000 par mois ;
//  - limite par personne et par jour.
const MONTHLY_DETAILS_CAP = 9000;
const DAILY_PER_USER = 400;
const MAX_ITEMS = 25;
const CACHE_DAYS = 30;

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

type Item = { key: string; name: string; address?: string | null; city?: string | null; cc?: string | null; near?: { lat: number; lng: number } | null; kind?: 'place' | 'city' };
const km = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) =>
  Math.hypot((a.lat - b.lat) * 111, (a.lng - b.lng) * 111 * Math.cos((b.lat * Math.PI) / 180));

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const url = Deno.env.get('SUPABASE_URL')!;
    const anon = Deno.env.get('SUPABASE_ANON_KEY')!;
    const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const key = Deno.env.get('GOOGLE_PLACES_KEY');
    const browserKey = Deno.env.get('GOOGLE_MAPS_BROWSER_KEY') ?? null;

    const userClient = createClient(url, anon, { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } });
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) return json({ error: 'Connectez-vous pour continuer.' }, 401);

    const body = await req.json().catch(() => ({}));
    const action = String(body.action ?? '');

    // L'appli demande si Google est prêt, et la clé de carte (publique, restreinte aux sites Triply).
    if (action === 'config') return json({ configured: !!key, mapKey: browserKey });
    if (!key) return json({ configured: false });

    const admin = createClient(url, service);
    const monthStart = new Date(); monthStart.setUTCDate(1); monthStart.setUTCHours(0, 0, 0, 0);
    const dayAgo = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
    const [{ count: monthCount }, { count: dayCount }] = await Promise.all([
      admin.from('usage_events').select('id', { count: 'exact', head: true }).eq('kind', 'google.details').gte('created_at', monthStart.toISOString()),
      admin.from('usage_events').select('id', { count: 'exact', head: true }).eq('kind', 'google.details').eq('user_id', user.id).gte('created_at', dayAgo),
    ]);
    let budget = Math.min(MONTHLY_DETAILS_CAP - (monthCount ?? 0), DAILY_PER_USER - (dayCount ?? 0));
    if (budget <= 0) return json({ configured: true, limited: true, results: [] });

    const items = (Array.isArray(body.items) ? body.items : []).slice(0, MAX_ITEMS) as Item[];
    const results: Record<string, unknown>[] = [];
    const fresh = new Date(Date.now() - CACHE_DAYS * 86400000).toISOString();
    let detailsCalls = 0;

    for (const it of items) {
      const name = String(it.name ?? '').trim().slice(0, 150);
      if (!name || typeof it.key !== 'string') continue;
      const text = [name, it.address || it.city].filter(Boolean).join(', ').slice(0, 250);

      // 1. Recherche : identifiant seulement (gratuit).
      const searchBody: Record<string, unknown> = { textQuery: text, languageCode: 'fr', pageSize: 1 };
      if (it.cc && /^[A-Za-z]{2}$/.test(it.cc)) searchBody.regionCode = it.cc.toLowerCase();
      if (it.near) searchBody.locationBias = { circle: { center: { latitude: it.near.lat, longitude: it.near.lng }, radius: 50000 } };
      const sr = await fetch('https://places.googleapis.com/v1/places:searchText', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': 'places.id' },
        body: JSON.stringify(searchBody),
      });
      if (!sr.ok) { console.error('searchText', sr.status, (await sr.text()).slice(0, 200)); results.push({ key: it.key, found: false }); continue; }
      const placeId = (await sr.json()).places?.[0]?.id as string | undefined;
      if (!placeId) { results.push({ key: it.key, found: false }); continue; }

      // 2. Déjà connu et récent ? Pas de nouvel appel.
      const { data: known } = await admin.from('places').select('id, lat, lng, coords_at')
        .eq('provider', 'google').eq('external_id', placeId).maybeSingle();
      if (known?.lat != null && known.coords_at && known.coords_at > fresh) {
        results.push({ key: it.key, found: true, place_id: known.id, google_id: placeId, lat: known.lat, lng: known.lng });
        continue;
      }
      if (budget <= 0) { results.push({ key: it.key, found: false, limited: true }); continue; }

      // 3. Position et adresse (« Essentials »).
      const dr = await fetch(`https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}?languageCode=fr`, {
        headers: { 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': 'id,location,formattedAddress' },
      });
      budget--; detailsCalls++;
      if (!dr.ok) { console.error('details', dr.status); results.push({ key: it.key, found: false }); continue; }
      const d = await dr.json();
      const loc = d.location ? { lat: d.location.latitude as number, lng: d.location.longitude as number } : null;
      if (!loc) { results.push({ key: it.key, found: false }); continue; }
      // Homonyme loin de l'étape : refusé.
      if (it.near && it.kind !== 'city' && km(loc, it.near) > 60) { results.push({ key: it.key, found: false, far: true }); continue; }

      const row = {
        provider: 'google', external_id: placeId, name: name.slice(0, 120), lat: loc.lat, lng: loc.lng,
        country_code: it.cc ? it.cc.toUpperCase().slice(0, 2) : null, coords_at: new Date().toISOString(), created_by: user.id,
        ...(it.address ? { address: String(it.address).slice(0, 200) } : {}),
      };
      const { data: saved, error } = known
        ? await admin.from('places').update({ lat: loc.lat, lng: loc.lng, coords_at: row.coords_at }).eq('id', known.id).select('id').single()
        : await admin.from('places').insert(row).select('id').single();
      if (error) console.error('places', error.message);
      results.push({ key: it.key, found: true, place_id: saved?.id ?? known?.id ?? null, google_id: placeId, lat: loc.lat, lng: loc.lng, address: d.formattedAddress ?? null });
    }

    if (detailsCalls) {
      await admin.from('usage_events').insert(Array.from({ length: detailsCalls }, () => ({ user_id: user.id, kind: 'google.details', units: 1, est_cost_micro: 0 })));
    }
    return json({ configured: true, results });
  } catch (e) {
    console.error(e);
    return json({ error: 'Erreur serveur inattendue.' }, 500);
  }
});
