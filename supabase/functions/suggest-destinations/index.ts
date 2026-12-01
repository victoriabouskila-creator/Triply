import { createClient } from 'npm:@supabase/supabase-js@2';

// Idées de destinations tirées du web via Tavily (clé dans les secrets Supabase : SEARCH_API_KEY).
// Un appel « basic » coûte 1 crédit Tavily, soit environ 0,008 $, converti en euros (taux indicatif).
const DAILY_LIMIT = 10;
const USD_TO_EUR = 0.92;
const COST_MICRO_EUR = Math.round(8000 * USD_TO_EUR);
const MAX_QUERY = 120;

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const url = Deno.env.get('SUPABASE_URL')!;
    const anon = Deno.env.get('SUPABASE_ANON_KEY')!;
    const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const apiKey = Deno.env.get('SEARCH_API_KEY');
    if (!apiKey) return json({ error: 'La recherche web n’est pas configurée sur le serveur.' }, 500);

    const userClient = createClient(url, anon, { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } });
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) return json({ error: 'Connecte-toi pour continuer.' }, 401);

    const body = await req.json().catch(() => ({}));
    const query = String(body?.query ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_QUERY);
    if (query.length < 3) return json({ error: 'Décris un peu ce que tu cherches (3 caractères minimum).' }, 400);

    const admin = createClient(url, service);
    const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
    const { count } = await admin.from('usage_events').select('id', { count: 'exact', head: true })
      .eq('user_id', user.id).eq('kind', 'search.web').gte('created_at', since);
    if ((count ?? 0) >= DAILY_LIMIT) return json({ error: `Limite atteinte : ${DAILY_LIMIT} recherches par jour.` }, 429);

    const res = await fetch('https://api.tavily.com/search', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        query: `${query} voyage destinations idées`,
        search_depth: 'basic',
        max_results: 6,
        topic: 'general',
        include_answer: false,
      }),
    });
    if (!res.ok) return json({ error: 'La recherche est indisponible pour le moment. Réessaie plus tard.' }, 502);
    const out = await res.json();

    const results = ((out.results ?? []) as { title?: string; url?: string; content?: string; score?: number }[])
      .filter((r) => r.url && r.title)
      .map((r) => {
        let domain = '';
        try { domain = new URL(r.url!).hostname.replace(/^www\./, ''); } catch { /* URL invalide : on ignore le domaine */ }
        return {
          title: String(r.title).slice(0, 160),
          url: r.url,
          domain,
          snippet: String(r.content ?? '').slice(0, 300),
        };
      });

    await admin.from('usage_events').insert({
      user_id: user.id, kind: 'search.web', units: 1, est_cost_micro: COST_MICRO_EUR,
    });

    return json({ results, checked_at: new Date().toISOString() });
  } catch (e) {
    console.error(e);
    return json({ error: 'Erreur serveur inattendue.' }, 500);
  }
});
