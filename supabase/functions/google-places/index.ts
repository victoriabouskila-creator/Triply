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
const MONTHLY_AUTOCOMPLETE_CAP = 9000;
// « Lieux autour d'une photo » (Nearby Search Pro) : 5 000 gratuites par mois chez Google → plafond FriendTrip à 4 500.
// Accord de la propriétaire le 13/12/2026, uniquement dans la part gratuite.
const MONTHLY_NEARBY_CAP = 4500;
const DAILY_NEARBY_PER_USER = 200;
const MAX_POINTS = 40;
const DAILY_AUTOCOMPLETE_PER_USER = 300;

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

    // ---------- Lieux autour des photos d'un voyage (création d'un voyage à partir des photos) ----------
    if (action === 'nearby') {
      const pts = (Array.isArray(body.points) ? body.points : []).slice(0, MAX_POINTS)
        .filter((p: { lat?: number; lng?: number }) => Number.isFinite(p?.lat) && Number.isFinite(p?.lng)) as { lat: number; lng: number }[];
      if (!pts.length) return json({ configured: true, results: [] });
      const mStart = new Date(); mStart.setUTCDate(1); mStart.setUTCHours(0, 0, 0, 0);
      const dAgo = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
      const [{ count: m }, { count: d }] = await Promise.all([
        admin.from('usage_events').select('id', { count: 'exact', head: true }).eq('kind', 'google.nearby').gte('created_at', mStart.toISOString()),
        admin.from('usage_events').select('id', { count: 'exact', head: true }).eq('kind', 'google.nearby').eq('user_id', user.id).gte('created_at', dAgo),
      ]);
      let left = Math.min(MONTHLY_NEARBY_CAP - (m ?? 0), DAILY_NEARBY_PER_USER - (d ?? 0));
      const now = new Date().toISOString();
      const results: unknown[] = [];
      for (const pt of pts) {
        if (left <= 0) { results.push({ limited: true, candidates: [] }); continue; }
        left--;
        const r = await fetch('https://places.googleapis.com/v1/places:searchNearby', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key,
            'X-Goog-FieldMask': 'places.id,places.displayName,places.types,places.location,places.formattedAddress,places.addressComponents' },
          body: JSON.stringify({ languageCode: 'fr', maxResultCount: 5, rankPreference: 'DISTANCE',
            locationRestriction: { circle: { center: { latitude: pt.lat, longitude: pt.lng }, radius: 150 } } }),
        });
        await admin.from('usage_events').insert({ user_id: user.id, kind: 'google.nearby', units: 1, est_cost_micro: 0 });
        if (!r.ok) { console.error('nearby', r.status, (await r.text()).slice(0, 200)); results.push({ candidates: [] }); continue; }
        const out = await r.json();
        const candidates = [];
        for (const g of (out.places ?? []) as Record<string, any>[]) try {
          // Certaines parties d'adresse n'ont pas de « types » : on ne doit jamais planter dessus.
          const comps = ((g.addressComponents ?? []) as { types?: string[]; longText?: string; shortText?: string }[]).filter((c) => Array.isArray(c?.types));
          const has = (t: string) => comps.find((c) => c.types!.includes(t));
          const city = has('locality')?.longText ?? has('postal_town')?.longText ?? has('administrative_area_level_2')?.longText ?? null;
          const cc = has('country')?.shortText ?? null;
          const loc = g.location ? { lat: g.location.latitude as number, lng: g.location.longitude as number } : null;
          const name = String(g.displayName?.text ?? '').slice(0, 120);
          if (!g.id || !name || !loc) continue;
          const address = g.formattedAddress ? String(g.formattedAddress).slice(0, 200) : null;
          const { data: known } = await admin.from('places').select('id').eq('provider', 'google').eq('external_id', g.id).maybeSingle();
          const { data: saved } = known
            ? await admin.from('places').update({ lat: loc.lat, lng: loc.lng, coords_at: now, ...(address ? { address } : {}) }).eq('id', known.id).select('id').single()
            : await admin.from('places').insert({ provider: 'google', external_id: g.id, name, lat: loc.lat, lng: loc.lng, address, country_code: cc, coords_at: now, created_by: user.id }).select('id').single();
          candidates.push({ place_id: saved?.id ?? known?.id ?? null, google_id: g.id, name, types: (g.types ?? []).slice(0, 8), address, city, cc, lat: loc.lat, lng: loc.lng });
        } catch (e) { console.error('nearby place', (e as Error).message); }
        results.push({ candidates });
      }
      return json({ configured: true, results });
    }

    // ---------- Suggestions pendant la frappe (comme Google Maps), autour de la ville du jour ----------
    // Facturation Google : chaque suggestion compte dans « Autocomplete Requests » (10 000 gratuites / mois),
    // la session se termine par un « détail Essentials » (déjà plafonné ci-dessous). Plafond Triply : 9 000 / mois.
    if (action === 'autocomplete' || action === 'pick') {
      const mStart = new Date(); mStart.setUTCDate(1); mStart.setUTCHours(0, 0, 0, 0);
      const dAgo = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
      const session = String(body.session ?? '').replace(/[^A-Za-z0-9-]/g, '').slice(0, 64) || null;
      if (action === 'autocomplete') {
        const input = String(body.input ?? '').trim().slice(0, 120);
        if (input.length < 2) return json({ configured: true, suggestions: [] });
        const [{ count: m }, { count: d }] = await Promise.all([
          admin.from('usage_events').select('id', { count: 'exact', head: true }).eq('kind', 'google.autocomplete').gte('created_at', mStart.toISOString()),
          admin.from('usage_events').select('id', { count: 'exact', head: true }).eq('kind', 'google.autocomplete').eq('user_id', user.id).gte('created_at', dAgo),
        ]);
        if ((m ?? 0) >= MONTHLY_AUTOCOMPLETE_CAP || (d ?? 0) >= DAILY_AUTOCOMPLETE_PER_USER) return json({ configured: true, limited: true, suggestions: [] });
        const acReq: Record<string, unknown> = { input, languageCode: 'fr' };
        if (session) acReq.sessionToken = session;
        const near = body.near as { lat?: number; lng?: number } | null;
        if (near && Number.isFinite(near.lat) && Number.isFinite(near.lng)) {
          acReq.locationBias = { circle: { center: { latitude: near.lat, longitude: near.lng }, radius: 30000 } };
          acReq.origin = { latitude: near.lat, longitude: near.lng };
        }
        if (typeof body.cc === 'string' && /^[A-Za-z]{2}$/.test(body.cc)) acReq.regionCode = body.cc.toLowerCase();
        const r = await fetch('https://places.googleapis.com/v1/places:autocomplete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key,
            'X-Goog-FieldMask': 'suggestions.placePrediction.placeId,suggestions.placePrediction.structuredFormat,suggestions.placePrediction.types,suggestions.placePrediction.distanceMeters' },
          body: JSON.stringify(acReq),
        });
        await admin.from('usage_events').insert({ user_id: user.id, kind: 'google.autocomplete', units: 1, est_cost_micro: 0 });
        if (!r.ok) { console.error('autocomplete', r.status, (await r.text()).slice(0, 200)); return json({ configured: true, suggestions: [] }); }
        const out = await r.json();
        const suggestions = (out.suggestions ?? []).map((x: { placePrediction?: Record<string, any> }) => x.placePrediction).filter(Boolean).slice(0, 6)
          .map((p: Record<string, any>) => ({
            id: p.placeId as string,
            name: p.structuredFormat?.mainText?.text ?? '',
            detail: p.structuredFormat?.secondaryText?.text ?? '',
            types: (p.types ?? []).slice(0, 8),
            km: typeof p.distanceMeters === 'number' ? Math.round(p.distanceMeters / 100) / 10 : null,
          }));
        return json({ configured: true, suggestions });
      }
      // Choix d'une suggestion : position + adresse (« Essentials »), ce qui clôt la session.
      const gid = String(body.placeId ?? '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 300);
      const pname = String(body.name ?? '').trim().slice(0, 120);
      if (!gid || !pname) return json({ error: 'Lieu manquant.' }, 400);
      const { data: known } = await admin.from('places').select('id, lat, lng, address, coords_at').eq('provider', 'google').eq('external_id', gid).maybeSingle();
      const freshAt = new Date(Date.now() - CACHE_DAYS * 86400000).toISOString();
      if (known?.lat != null && known.coords_at && known.coords_at > freshAt) {
        return json({ configured: true, found: true, place_id: known.id, google_id: gid, lat: known.lat, lng: known.lng, address: known.address });
      }
      const [{ count: mc }, { count: dc }] = await Promise.all([
        admin.from('usage_events').select('id', { count: 'exact', head: true }).eq('kind', 'google.details').gte('created_at', mStart.toISOString()),
        admin.from('usage_events').select('id', { count: 'exact', head: true }).eq('kind', 'google.details').eq('user_id', user.id).gte('created_at', dAgo),
      ]);
      if ((mc ?? 0) >= MONTHLY_DETAILS_CAP || (dc ?? 0) >= DAILY_PER_USER) return json({ configured: true, limited: true, found: false });
      const dr = await fetch(`https://places.googleapis.com/v1/places/${encodeURIComponent(gid)}?languageCode=fr${session ? `&sessionToken=${session}` : ''}`, {
        headers: { 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': 'id,location,formattedAddress,types' },
      });
      await admin.from('usage_events').insert({ user_id: user.id, kind: 'google.details', units: 1, est_cost_micro: 0 });
      if (!dr.ok) { console.error('details', dr.status); return json({ configured: true, found: false }); }
      const d = await dr.json();
      const loc = d.location ? { lat: d.location.latitude as number, lng: d.location.longitude as number } : null;
      if (!loc) return json({ configured: true, found: false });
      const address = d.formattedAddress ? String(d.formattedAddress).slice(0, 200) : null;
      const cc = typeof body.cc === 'string' && /^[A-Za-z]{2}$/.test(body.cc) ? body.cc.toUpperCase() : null;
      const now = new Date().toISOString();
      const { data: saved, error } = known
        ? await admin.from('places').update({ lat: loc.lat, lng: loc.lng, coords_at: now, ...(address ? { address } : {}) }).eq('id', known.id).select('id').single()
        : await admin.from('places').insert({ provider: 'google', external_id: gid, name: pname, lat: loc.lat, lng: loc.lng, address, country_code: cc, coords_at: now, created_by: user.id }).select('id').single();
      if (error) console.error('places', error.message);
      return json({ configured: true, found: true, place_id: saved?.id ?? known?.id ?? null, google_id: gid, lat: loc.lat, lng: loc.lng, address, types: d.types ?? [] });
    }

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
      const { data: known } = await admin.from('places').select('id, lat, lng, coords_at, address')
        .eq('provider', 'google').eq('external_id', placeId).maybeSingle();
      if (known?.lat != null && known.coords_at && known.coords_at > fresh) {
        results.push({ key: it.key, found: true, place_id: known.id, google_id: placeId, lat: known.lat, lng: known.lng, address: known.address ?? null });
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
