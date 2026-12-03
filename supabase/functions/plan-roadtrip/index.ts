import { createClient } from 'npm:@supabase/supabase-js@2';

// Road trip sur mesure : l'IA (Claude Haiku 5.5) propose un itinéraire logique, puis Mapbox vérifie
// les vrais temps de route en voiture. Un trajet en voiture plus long que la limite choisie est refusé :
// l'IA doit corriger (étape intermédiaire, train ou avion si accepté). Rien n'est enregistré ici :
// l'utilisateur choisit ensuite d'utiliser ou non la proposition.
const MODEL = 'claude-haiku-5-5';
const DAILY_LIMIT = 10;
const USD_TO_EUR = 0.92;

const SYSTEM = `Tu es l'expert road trip de Triply. Tu proposes UN itinéraire en plusieurs étapes, en français.

Règles :
- Ordre géographique logique : pas d'aller-retour, pas de zigzag. Chaque étape est une ville réelle (ou un village connu), avec son code pays ISO à 2 lettres.
- Respecte la contrainte « voiture_max_heures » : aucun trajet en voiture ne doit dépasser cette durée de route. Si deux étapes sont trop loin, ajoute une étape intermédiaire intéressante, ou prends le train, ou l'avion si « avion_accepte » vaut true.
- L'avion seulement pour une longue distance (plus de 600 km environ) et seulement si « avion_accepte » vaut true.
- Répartis les nuits selon la durée totale du voyage (« jours ») : au moins 2 nuits par étape quand c'est possible, plus pour les grandes villes. Avec des enfants, moins d'étapes et des trajets plus courts.
- Adapte au groupe et aux envies indiquées.
- Si « corrections » est fourni, ce sont les trajets refusés lors de la proposition précédente : corrige-les.
Réponds UNIQUEMENT avec un JSON valide :
{"nom":"titre court","resume":"une phrase","etapes":[{"ville":"Séville","pays":"ES","nuits":2,"pourquoi":"une phrase"}],"trajets":[{"mode":"car|train|plane|boat|bus","duree_estimee":"2 h"}]}
« trajets » a exactement une entrée de moins que « etapes » (trajet de l'étape i à l'étape i+1).`;

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

function parseModelJson(text: string) {
  const c = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
  try { return JSON.parse(c); } catch { /* suite */ }
  const a = c.indexOf('{'); const b = c.lastIndexOf('}');
  if (a >= 0 && b > a) return JSON.parse(c.slice(a, b + 1));
  throw new Error('json');
}

type Plan = { nom?: string; resume?: string; etapes?: { ville?: string; pays?: string; nuits?: number; pourquoi?: string }[]; trajets?: { mode?: string; duree_estimee?: string }[] };
const MODES = ['car', 'train', 'plane', 'boat', 'bus'];

async function geocode(city: string, cc: string, token: string) {
  const p = new URLSearchParams({ access_token: token, limit: '1', types: 'place,locality,region', country: cc.toLowerCase(), language: 'fr' });
  const r = await fetch(`https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(city)}.json?${p}`);
  if (!r.ok) return null;
  const f = (await r.json()).features?.[0];
  return f ? { lng: f.center[0] as number, lat: f.center[1] as number } : null;
}
async function driving(a: { lng: number; lat: number }, b: { lng: number; lat: number }, token: string) {
  const r = await fetch(`https://api.mapbox.com/directions/v5/mapbox/driving/${a.lng},${a.lat};${b.lng},${b.lat}?overview=false&access_token=${token}`);
  if (!r.ok) return null;
  const route = (await r.json()).routes?.[0];
  return route ? { hours: route.duration / 3600, km: route.distance / 1000 } : null;
}
const km = (a: { lng: number; lat: number }, b: { lng: number; lat: number }) =>
  Math.hypot((a.lat - b.lat) * 111, (a.lng - b.lng) * 111 * Math.cos((a.lat * Math.PI) / 180));
const fmtH = (h: number) => { const m = Math.round(h * 60); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${String(m % 60).padStart(2, '0')}` : ''}`; };

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const url = Deno.env.get('SUPABASE_URL')!;
    const anon = Deno.env.get('SUPABASE_ANON_KEY')!;
    const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const apiKey = Deno.env.get('ANTHROPIC_API_KEY');
    if (!apiKey) return json({ error: 'La clé IA n’est pas configurée sur le serveur.' }, 500);

    const userClient = createClient(url, anon, { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } });
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) return json({ error: 'Connectez-vous pour continuer.' }, 401);

    const body = await req.json().catch(() => ({}));
    const envies = String(body.envies ?? '').trim().slice(0, 300);
    const depart = String(body.depart ?? '').trim().slice(0, 100);
    const jours = Math.min(30, Math.max(3, Number(body.jours) || 7));
    const maxCar = Math.min(10, Math.max(1, Number(body.voiture_max_heures) || 4));
    const allowPlane = body.avion_accepte !== false;
    const groupe = String(body.groupe ?? '').slice(0, 40);
    // Jeton Mapbox public de l'application (fait pour être public), envoyé par l'appli.
    const token = typeof body.mapbox_token === 'string' && body.mapbox_token.startsWith('pk.') ? body.mapbox_token : '';
    if (envies.length < 3 && depart.length < 2) return json({ error: 'Dites où vous voulez aller (pays, région) ou vos envies.' }, 400);
    if (!token) return json({ error: 'Carte non configurée.' }, 500);

    const admin = createClient(url, service);
    const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
    const { count } = await admin.from('usage_events').select('id', { count: 'exact', head: true })
      .eq('user_id', user.id).eq('kind', 'ai.roadtrip').gte('created_at', since);
    if ((count ?? 0) >= DAILY_LIMIT) return json({ error: `Limite atteinte : ${DAILY_LIMIT} road trips sur mesure par jour.` }, 429);

    let corrections: string[] = [];
    let inTok = 0; let outTok = 0;
    let best: Record<string, unknown> | null = null;

    for (let attempt = 0; attempt < 2; attempt++) {
      const payload = { envies, depart_ou_region: depart || null, jours, groupe: groupe || null, voiture_max_heures: maxCar, avion_accepte: allowPlane, corrections: corrections.length ? corrections : null };
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
        body: JSON.stringify({ model: MODEL, max_tokens: 2500, system: SYSTEM, messages: [{ role: 'user', content: JSON.stringify(payload) }] }),
      });
      if (!res.ok) { console.error('anthropic', res.status); return json({ error: 'Le service IA est indisponible pour le moment. Réessayez plus tard.' }, 502); }
      const out = await res.json();
      inTok += out.usage?.input_tokens ?? 0; outTok += out.usage?.output_tokens ?? 0;
      let plan: Plan;
      try { plan = parseModelJson((out.content ?? []).map((b: { text?: string }) => b.text ?? '').join('')); }
      catch { continue; }
      const etapes = (plan.etapes ?? []).filter((e) => e.ville && /^[A-Za-z]{2}$/.test(e.pays ?? '')).slice(0, 10);
      if (etapes.length < 2) continue;

      // Vérification : chaque ville existe, et chaque trajet en voiture tient dans la limite.
      const points = await Promise.all(etapes.map((e) => geocode(e.ville!, e.pays!, token)));
      const legs: { mode: string; time: string; checked: boolean; km: number | null }[] = [];
      const problems: string[] = [];
      for (let i = 0; i < etapes.length - 1; i++) {
        const a = points[i]; const b = points[i + 1];
        let mode = MODES.includes(plan.trajets?.[i]?.mode ?? '') ? plan.trajets![i].mode! : 'car';
        const est = String(plan.trajets?.[i]?.duree_estimee ?? '').slice(0, 30);
        if (!a || !b) { legs.push({ mode, time: est || '?', checked: false, km: null }); continue; }
        const dist = km(a, b);
        if (mode === 'plane' && !allowPlane) mode = 'car';
        if (mode === 'car' || mode === 'bus') {
          const d = await driving(a, b, token);
          if (!d) { problems.push(`${etapes[i].ville} → ${etapes[i + 1].ville} : pas de route en voiture (mer ?)`); legs.push({ mode, time: est || '?', checked: false, km: Math.round(dist) }); continue; }
          if (d.hours > maxCar) problems.push(`${etapes[i].ville} → ${etapes[i + 1].ville} : ${fmtH(d.hours)} de voiture, plus que ${maxCar} h`);
          legs.push({ mode, time: fmtH(d.hours), checked: true, km: Math.round(d.km) });
        } else {
          if (mode === 'plane' && dist < 300) problems.push(`${etapes[i].ville} → ${etapes[i + 1].ville} : trop proche pour l'avion`);
          legs.push({ mode, time: est || '?', checked: false, km: Math.round(dist) });
        }
      }
      const missing = etapes.filter((_, i) => !points[i]).map((e) => e.ville);
      const result = {
        name: String(plan.nom ?? 'Road trip').slice(0, 80), pitch: String(plan.resume ?? '').slice(0, 300),
        stops: etapes.map((e) => ({ city: String(e.ville).slice(0, 80), country_code: e.pays!.toUpperCase(), nights: Math.max(0, Math.min(14, Number(e.nuits) || 1)), why: String(e.pourquoi ?? '').slice(0, 200) })),
        legs, problems, missing,
      };
      best = result;
      if (!problems.length && !missing.length) break;
      corrections = [...problems, ...missing.map((m) => `${m} : ville introuvable, choisis-en une autre`)];
    }

    await admin.from('usage_events').insert({
      user_id: user.id, kind: 'ai.roadtrip', units: 1,
      est_cost_micro: Math.round((inTok * 0.1 + outTok * 0.5) * USD_TO_EUR),
    });
    if (!best) return json({ error: 'L’IA n’a pas pu proposer de road trip. Réessayez avec d’autres mots.' }, 502);
    return json(best);
  } catch (e) {
    console.error(e);
    return json({ error: 'Erreur serveur inattendue.' }, 500);
  }
});
