import { createClient } from 'npm:@supabase/supabase-js@2';

// Mise en forme d'un récit de voyage par Claude Haiku 5.5 (clé ANTHROPIC_API_KEY dans les secrets Supabase).
// Le texte reste celui de l'auteur : on organise, on n'ajoute ni lieu, ni expérience, ni avis.
const MODEL = 'claude-haiku-5-5';
const DAILY_LIMIT = 5;
const MAX_BODY = 10000;
// Taux indicatif USD -> EUR pour le suivi des coûts (à mettre à jour si besoin).
const USD_TO_EUR = 0.92;

const SYSTEM = `Tu aides un voyageur à mettre en forme le récit qu'il a écrit. Réponds en français.

Règles strictes :
- Garde tous les faits, lieux, dates, avis et émotions exprimés par l'auteur. N'en ajoute aucun.
- N'invente jamais d'expérience, de lieu visité, de prix, d'horaire ou d'avis.
- Améliore la clarté, la structure et la fluidité : paragraphes courts, ordre logique, fautes corrigées.
- Garde le ton et la personne de l'auteur (je/nous).
- Ne fais pas de liste à puces sauf si l'auteur en a déjà écrit.
- Réponds UNIQUEMENT avec un objet JSON valide, sans texte autour, au format : {"text":"le récit mis en forme"}`;

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

function parseModelJson(text: string) {
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
  return JSON.parse(cleaned);
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const url = Deno.env.get('SUPABASE_URL')!;
    const anon = Deno.env.get('SUPABASE_ANON_KEY')!;
    const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const apiKey = Deno.env.get('ANTHROPIC_API_KEY');
    if (!apiKey) return json({ error: 'La clé IA n’est pas configurée sur le serveur.' }, 500);

    const auth = req.headers.get('Authorization') ?? '';
    const userClient = createClient(url, anon, { global: { headers: { Authorization: auth } } });
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) return json({ error: 'Connecte-toi pour continuer.' }, 401);

    const { body } = await req.json();
    const text = typeof body === 'string' ? body.trim() : '';
    if (text.length < 20) return json({ error: 'Écrivez au moins quelques phrases avant la mise en forme.' }, 400);
    if (text.length > MAX_BODY) return json({ error: `Le texte dépasse ${MAX_BODY} caractères.` }, 400);

    const admin = createClient(url, service);
    const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
    const { count } = await admin.from('usage_events').select('id', { count: 'exact', head: true })
      .eq('user_id', user.id).eq('kind', 'post.format').gte('created_at', since);
    if ((count ?? 0) >= DAILY_LIMIT) return json({ error: `Limite atteinte : ${DAILY_LIMIT} mises en forme par jour.` }, 429);

    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 4000,
        system: SYSTEM,
        messages: [{ role: 'user', content: 'Voici le récit à mettre en forme (JSON) :\n' + JSON.stringify({ recit: text }) }],
      }),
    });
    if (!res.ok) return json({ error: 'Le service IA est indisponible pour le moment. Réessayez plus tard.' }, 502);
    const out = await res.json();
    const raw = (out.content ?? []).map((b: { text?: string }) => b.text ?? '').join('');

    let formatted: string;
    try {
      const parsed = parseModelJson(raw);
      formatted = typeof parsed?.text === 'string' ? parsed.text.trim() : '';
    } catch {
      return json({ error: 'La réponse de l’IA n’a pas pu être lue. Réessayez.' }, 502);
    }
    if (!formatted) return json({ error: 'La mise en forme est vide. Réessayez.' }, 502);

    const inTok = out.usage?.input_tokens ?? 0;
    const outTok = out.usage?.output_tokens ?? 0;
    await admin.from('usage_events').insert({
      user_id: user.id, kind: 'post.format', units: 1,
      est_cost_micro: Math.round((inTok * 0.1 + outTok * 0.5) * USD_TO_EUR),
    });

    return json({ text: formatted.slice(0, MAX_BODY) });
  } catch (e) {
    return json({ error: 'Erreur inattendue. Réessayez.', detail: String(e) }, 500);
  }
});
