import { createClient } from 'npm:@supabase/supabase-js@2';

// « Racontez votre voyage à l'IA » : à partir du récit (écrit ou dicté), Claude Haiku 5.5 relève
// UNIQUEMENT les lieux que la personne cite, avec ce qu'elle en dit. Rien n'est enregistré ici :
// l'appli affiche la liste, la personne la corrige puis valide.
const MODEL = 'claude-haiku-5-5';
const DAILY_LIMIT = 15;
const MAX_TEXT = 8000;
const CATEGORIES = ['hotel', 'restaurant', 'cafe', 'bar', 'activity', 'visit', 'nature', 'beach', 'shopping', 'transport', 'other'];
const SLOTS = ['morning', 'lunch', 'afternoon', 'dinner', 'evening'];
const USD_TO_EUR = 0.92;

const SYSTEM = `Tu aides une personne à raconter un voyage qu'elle a DÉJÀ fait, dans l'application FriendTrip.
À partir de son récit, tu relèves chaque lieu précis qu'elle cite (hôtel, restaurant, café, bar, musée, monument, plage, parc, boutique, activité, excursion…).

Règles strictes :
- N'invente RIEN. Uniquement les lieux nommés ou clairement désignés dans le récit. Pas de suggestion, pas de lieu « probable ».
- Un lieu vague sans nom (« un petit resto sur le port ») : garde-le seulement si la description permet de le reconnaître, sinon ignore-le.
- Corrige l'orthographe des noms connus (ex. « colisé » → « Colisée »), sans changer de lieu.
- "ville" : la ville ou la zone du lieu d'après le récit et les étapes fournies (null si inconnue).
- "jour" : numéro du jour du voyage (1, 2, 3…) si le récit permet de le savoir (« le premier soir », « le 3e jour », une date), sinon null.
- "categorie" parmi : ${CATEGORIES.join(', ')}.
- "moment" parmi : ${SLOTS.join(', ')} (hôtel : evening ; déjeuner : lunch ; dîner : dinner), ou null.
- "avis" : "yes" si la personne a clairement aimé / recommande, "no" si elle déconseille ou a été déçue, "meh" si mitigé, null si elle n'en dit rien.
- "note" : un nombre de 1 à 5 SEULEMENT si la personne donne une note explicite, sinon null.
- "bien" et "moins_bien" : reprends en quelques mots ce qu'ELLE a dit (pas d'ajout), sinon null.
- "prix" : montant en euros seulement s'il est dit, avec "unite" parmi total, night, person ; sinon null.

Réponds uniquement avec un JSON valide, sans texte autour :
{"lieux":[{"nom":"","ville":null,"jour":null,"categorie":"","moment":null,"avis":null,"note":null,"bien":null,"moins_bien":null,"prix":null,"unite":null}]}`;

const SYSTEM_NOUVEAU = `${SYSTEM.split('Réponds uniquement')[0]}
Le voyage n'existe pas encore dans l'application : tu relèves AUSSI ses grandes lignes, seulement d'après le récit.
- "titre" : un titre court et naturel (ex. « Rome en amoureux », « Road trip en Écosse »). Toujours rempli.
- "etapes" : les villes ou régions où la personne a dormi, dans l'ordre du voyage. "pays" = code ISO à deux lettres (IT, FR, US…). "nuits" seulement si le récit le permet, sinon null. "transports_vers_suivante" : liste ordonnée parmi plane, car, train, bus, boat, walk pour aller à l'étape suivante, si le récit le dit, sinon [].
- "debut" et "fin" (AAAA-MM-JJ) seulement si les dates sont claires. Sinon "periode" en mots (« octobre 2026 », « été 2025 ») si elle est donnée, et "nb_jours" si la durée est donnée. Pour « l'été dernier » ou « en mars », sers-toi de la date du jour fournie. N'invente pas de date.
- Pour chaque lieu, "etape" = numéro de l'étape (1, 2…) où il se trouve, et "jour" = numéro du jour dans tout le voyage si on peut le savoir, sinon null.

Réponds uniquement avec un JSON valide, sans texte autour :
{"titre":"","debut":null,"fin":null,"periode":null,"nb_jours":null,"etapes":[{"ville":"","pays":"","nuits":null,"transports_vers_suivante":[]}],"lieux":[{"nom":"","ville":null,"etape":1,"jour":null,"categorie":"","moment":null,"avis":null,"note":null,"bien":null,"moins_bien":null,"prix":null,"unite":null}]}`;
// Mode « avis » : la personne a dicté, lieu par lieu, ce qu'elle en a pensé. On ne fait que mettre en forme SES mots.
const SYSTEM_AVIS = `Tu aides une personne à donner son avis sur des lieux qu'elle a visités pendant un voyage (application FriendTrip).
Pour chaque lieu (repéré par "i"), tu reçois son nom, sa catégorie et ce que la personne en a dit (souvent dicté à voix haute, donc parfois mal ponctué).

Règles strictes :
- N'invente RIEN : uniquement ce que la personne a dit sur CE lieu.
- "avis" : "yes" si elle a aimé / recommande, "no" si elle déconseille ou a été déçue, "meh" si c'est mitigé, null si elle ne donne pas d'avis.
- "note" : un nombre de 1 à 5 SEULEMENT si elle donne une note (« je mets 4 », « 8 sur 10 » → 4), sinon null.
- "bien" : ce qu'elle a aimé, en quelques mots clairs, à la première personne si elle parle ainsi, sinon null.
- "moins_bien" : ce qu'elle a moins aimé, en quelques mots, sinon null.
- "prix" : montant en euros seulement s'il est dit, avec "unite" parmi total, night, person ; sinon null.
- Corrige les fautes et la ponctuation de la dictée, sans changer le sens.

Réponds uniquement avec un JSON valide, sans texte autour :
{"avis":[{"i":0,"avis":null,"note":null,"bien":null,"moins_bien":null,"prix":null,"unite":null}]}`;
const TRANSPORTS = ['plane', 'car', 'train', 'bus', 'boat', 'walk'];
const isDate = (v: unknown) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

function parseModelJson(text: string) {
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
  try { return JSON.parse(cleaned); } catch { /* on isole l'objet */ }
  const a = cleaned.indexOf('{'); const b = cleaned.lastIndexOf('}');
  if (a >= 0 && b > a) return JSON.parse(cleaned.slice(a, b + 1));
  throw new Error('json');
}
const str = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);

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
    const tripId = String(body.trip_id ?? '');

    if (body.mode === 'avis') {
      const { data: t } = await userClient.from('trips').select('id, owner_id').eq('id', tripId).maybeSingle();
      if (!t || t.owner_id !== user.id) return json({ error: 'Voyage introuvable.' }, 404);
      const list = (Array.isArray(body.avis) ? body.avis : []).slice(0, 60).flatMap((a: Record<string, unknown>) => {
        const texte = str(a.texte, 1500);
        const i = Number(a.i);
        return texte && Number.isInteger(i) && i >= 0 ? [{ i, nom: str(a.nom, 120), categorie: str(a.categorie, 20), texte }] : [];
      });
      if (!list.length) return json({ error: 'Dites au moins quelques mots sur un lieu.' }, 400);
      const adm = createClient(url, service);
      const since0 = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
      const { count: c0 } = await adm.from('usage_events').select('id', { count: 'exact', head: true })
        .eq('user_id', user.id).eq('kind', 'ai.raconter').gte('created_at', since0);
      if ((c0 ?? 0) >= DAILY_LIMIT) return json({ error: 'Limite atteinte pour aujourd’hui : réessayez demain.' }, 429);
      const r0 = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
        body: JSON.stringify({ model: MODEL, max_tokens: 4000, system: SYSTEM_AVIS,
          messages: [{ role: 'user', content: `Avis de la personne (JSON) :\n${JSON.stringify(list)}` }] }),
      });
      if (!r0.ok) { console.error('anthropic', r0.status, (await r0.text()).slice(0, 300)); return json({ error: 'Le service IA est indisponible pour le moment. Réessayez plus tard.' }, 502); }
      const o0 = await r0.json();
      const u0 = o0.usage ?? {};
      const usd0 = ((u0.input_tokens ?? 0) * 1 + (u0.output_tokens ?? 0) * 5) / 1_000_000;
      await adm.from('usage_events').insert({ user_id: user.id, kind: 'ai.raconter', units: 1, est_cost_micro: Math.round(usd0 * USD_TO_EUR * 1_000_000) });
      let p0;
      try { p0 = parseModelJson((o0.content ?? []).map((b: { text?: string }) => b.text ?? '').join('')); } catch {
        return json({ error: 'La réponse de l’IA n’a pas pu être lue. Réessayez.' }, 502);
      }
      const valid = new Set(list.map((x: { i: number }) => x.i));
      const reviews = (Array.isArray(p0?.avis) ? p0.avis : []).flatMap((a: Record<string, unknown>) => {
        const i = Number(a.i); if (!valid.has(i)) return [];
        const rating = Number(a.note); const price = Number(a.prix);
        return [{
          i,
          verdict: ['yes', 'meh', 'no'].includes(String(a.avis)) ? String(a.avis) : null,
          rating: Number.isInteger(rating) && rating >= 1 && rating <= 5 ? rating : null,
          pros: str(a.bien, 600), cons: str(a.moins_bien, 600),
          price: Number.isFinite(price) && price > 0 && price < 1_000_000 ? Math.round(price) : null,
          unit: ['total', 'night', 'person'].includes(String(a.unite)) ? String(a.unite) : 'total',
        }];
      });
      return json({ reviews });
    }

    const text = String(body.text ?? '').trim().slice(0, MAX_TEXT);
    if (text.length < 20) return json({ error: 'Racontez un peu plus votre voyage (quelques phrases).' }, 400);

    const nouveau = body.mode === 'nouveau';
    let trip: { id: string; owner_id: string; title: string; start_date: string | null; end_date: string | null } | null = null;
    if (!nouveau) {
      const { data } = await userClient.from('trips').select('id, owner_id, title, start_date, end_date').eq('id', tripId).maybeSingle();
      if (!data || data.owner_id !== user.id) return json({ error: 'Voyage introuvable.' }, 404);
      trip = data;
    }

    const admin = createClient(url, service);
    const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
    const { count } = await admin.from('usage_events').select('id', { count: 'exact', head: true })
      .eq('user_id', user.id).eq('kind', 'ai.raconter').gte('created_at', since);
    if ((count ?? 0) >= DAILY_LIMIT) return json({ error: 'Limite atteinte pour aujourd’hui : réessayez demain.' }, 429);

    const [{ data: stops }, { data: days }] = nouveau ? [{ data: [] as { label: string; country_code: string | null }[] }, { data: [] as { day_index: number; date: string | null }[] }] : await Promise.all([
      admin.from('trip_stops').select('label, country_code, position').eq('trip_id', tripId).order('position'),
      admin.from('trip_days').select('day_index, date').eq('trip_id', tripId).order('day_index'),
    ]);
    const context = nouveau ? { date_du_jour: new Date().toISOString().slice(0, 10) } : {
      voyage: trip!.title,
      dates: trip!.start_date ? { debut: trip!.start_date, fin: trip!.end_date } : null,
      etapes: (stops ?? []).map((s) => ({ ville: s.label, pays: s.country_code })),
      jours: (days ?? []).map((d) => ({ numero: d.day_index, date: d.date })),
    };

    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({
        model: MODEL, max_tokens: 6000, system: nouveau ? SYSTEM_NOUVEAU : SYSTEM,
        messages: [{ role: 'user', content: `${nouveau ? 'Contexte' : 'Contexte du voyage'} (JSON) :\n${JSON.stringify(context)}\n\nRécit de la personne :\n"""\n${text}\n"""` }],
      }),
    });
    if (!res.ok) {
      console.error('anthropic', res.status, (await res.text()).slice(0, 300));
      return json({ error: 'Le service IA est indisponible pour le moment. Réessayez plus tard.' }, 502);
    }
    const out = await res.json();
    const usage = out.usage ?? {};
    const usd = ((usage.input_tokens ?? 0) * 1 + (usage.output_tokens ?? 0) * 5) / 1_000_000;
    await admin.from('usage_events').insert({ user_id: user.id, kind: 'ai.raconter', units: 1, est_cost_micro: Math.round(usd * USD_TO_EUR * 1_000_000) });

    let parsed;
    try { parsed = parseModelJson((out.content ?? []).map((b: { text?: string }) => b.text ?? '').join('')); } catch {
      return json({ error: 'La réponse de l’IA n’a pas pu être lue. Réessayez.' }, 502);
    }
    // Grandes lignes du voyage (mode « nouveau ») : vérifiées avant d'être renvoyées.
    let voyage: Record<string, unknown> | null = null;
    if (nouveau) {
      const etapes = (Array.isArray(parsed?.etapes) ? parsed.etapes : []).slice(0, 15).flatMap((e: Record<string, unknown>) => {
        const ville = str(e.ville, 80);
        if (!ville) return [];
        const nuits = Number(e.nuits);
        return [{
          city: ville,
          country: typeof e.pays === 'string' && /^[A-Za-z]{2}$/.test(e.pays) ? e.pays.toUpperCase() : null,
          nights: Number.isInteger(nuits) && nuits >= 0 && nuits < 120 ? nuits : null,
          transports: (Array.isArray(e.transports_vers_suivante) ? e.transports_vers_suivante : []).filter((t: unknown) => TRANSPORTS.includes(String(t))).slice(0, 6),
        }];
      });
      let debut = isDate(parsed?.debut) ? String(parsed.debut) : null;
      let fin = isDate(parsed?.fin) ? String(parsed.fin) : null;
      if (debut && fin && fin < debut) { debut = null; fin = null; }
      if (debut && !fin) fin = null;
      const nb = Number(parsed?.nb_jours);
      voyage = {
        title: str(parsed?.titre, 80) ?? (etapes[0] ? `Voyage à ${etapes[0].city}` : 'Mon voyage'),
        start: debut && fin ? debut : null,
        end: debut && fin ? fin : null,
        period: str(parsed?.periode, 60),
        days: Number.isInteger(nb) && nb > 0 && nb <= 120 ? nb : null,
        stops: etapes,
      };
    }
    const maxDay = nouveau ? 120 : (days ?? []).length;
    const places = (Array.isArray(parsed?.lieux) ? parsed.lieux : []).slice(0, 60).flatMap((p: Record<string, unknown>) => {
      const name = str(p.nom, 120);
      if (!name) return [];
      const day = Number(p.jour);
      const rating = Number(p.note);
      const price = Number(p.prix);
      return [{
        name,
        city: str(p.ville, 80),
        stop: Number.isInteger(Number(p.etape)) && Number(p.etape) >= 1 ? Number(p.etape) : null,
        day: Number.isInteger(day) && day >= 1 && day <= Math.max(maxDay, 1) ? day : null,
        category: CATEGORIES.includes(String(p.categorie)) ? String(p.categorie) : 'other',
        slot: SLOTS.includes(String(p.moment)) ? String(p.moment) : null,
        verdict: ['yes', 'meh', 'no'].includes(String(p.avis)) ? String(p.avis) : null,
        rating: Number.isInteger(rating) && rating >= 1 && rating <= 5 ? rating : null,
        pros: str(p.bien, 600),
        cons: str(p.moins_bien, 600),
        price: Number.isFinite(price) && price > 0 && price < 1_000_000 ? Math.round(price) : null,
        unit: ['total', 'night', 'person'].includes(String(p.unite)) ? String(p.unite) : 'total',
      }];
    });
    return json({ places, trip: voyage });
  } catch (e) {
    console.error(e);
    return json({ error: 'Erreur serveur inattendue.' }, 500);
  }
});
