import { createClient } from 'npm:@supabase/supabase-js@2';

// Génération du programme de voyage par Claude Haiku 5.5. Clé stockée dans les secrets Supabase (ANTHROPIC_API_KEY).
const MODEL = 'claude-haiku-5-5';
const DAILY_LIMIT = 5;          // recherches d'adresses : DAILY_LIMIT * 2 par jour
const CHUNK_DAYS = 3;           // journées planifiées par appel (réponses courtes = jamais coupées)
const DAILY_CHUNKS = 20;        // morceaux de programme par jour et par utilisateur (≈ 60 journées)
const SLOTS = ['morning', 'lunch', 'afternoon', 'dinner', 'evening'] as const;
// Taux indicatif USD -> EUR pour le suivi des coûts (à mettre à jour si besoin).
const USD_TO_EUR = 0.92;

// Consigne propre à chaque type de groupe : le programme doit en être nettement différent.
const GROUP_GUIDE: Record<string, string> = {
  solo: 'Voyage seul·e : rythme à la carte, lieux sûrs et animés, découverte locale, activités faciles à rejoindre seul·e (visites guidées, cours, cafés).',
  couple: 'Voyage en couple : ambiance romantique, belles vues, dîners et rooftops, balades, expériences à deux (spa, cours de cuisine, coucher de soleil). Aucune activité pensée pour les enfants.',
  friends: 'Voyage entre amis : vie sociale et animée, brunchs, shopping, vie nocturne, activités de groupe, restaurants à partager. Rythme soutenu avec des pauses.',
  family: 'Voyage en famille : rythme adapté aux enfants, temps calme, activités ludiques et adaptées à l’âge, horaires raisonnables le soir, éviter les longues marches. Petits enfants : sieste et trajets courts. Adolescents : activités plus autonomes.',
  other: 'Groupe : tiens compte de la description libre fournie (autre) et des précisions indiquées.',
};

const SYSTEM = `Tu es l'assistant de voyage Triply. Tu proposes un programme de voyage en français, jour par jour.

Règles :
- Adapte chaque journée au type de groupe, aux préférences, au budget, au rythme et aux souhaits indiqués. Le programme doit être nettement différent selon le groupe (activités, rythme, lieux, horaires).
- Pour chaque jour, propose des activités pour les créneaux : morning, lunch, afternoon, dinner, evening (soirée facultative).
- Ne donne jamais d'horaires d'ouverture, de disponibilité, de réservation ni de prix garantis. Les estimations de coût sont indicatives.
- Si preferences.lieux_choisis est fourni, place ces lieux en priorit\u00e9 dans les bonnes journ\u00e9es, en regroupant ceux qui sont proches. Ne les remplace pas.
- Si preferences.budget_sur_place_inclus vaut false, n'inclus pas les d\u00e9penses sur place (restaurants, activit\u00e9s, mus\u00e9es) dans les montants ; indique-les s\u00e9par\u00e9ment. Si la valeur est null, ne suppose rien.
- Respecte strictement les restrictions (preferences.restrictions) : quartier ou type d'hébergement, régime, lieux à éviter.
- Si recommandations_amis est fourni, intègre celles qui correspondent au groupe et aux préférences. Pour une activité venant de ces recommandations, indique dans \"source_ami\" le nom exact de l'ami. Sinon, \"source_ami\" vaut null. N'attribue jamais à un ami une idée absente de cette liste.
- Distances, règle prioritaire : chaque journée se concentre sur UN quartier, ou deux quartiers voisins. Exemple de bonne journée : le matin une visite culturelle (musée, monument), déjeuner à quelques minutes à pied de cette visite, l'après-midi la découverte d'un quartier proche (balade, boutiques, cafés), dîner dans ce même quartier ou juste à côté.
- Entre deux activités qui se suivent : idéalement 15 minutes à pied, au maximum environ 30 minutes de transport en commun. Ne fais jamais traverser toute la ville plusieurs fois dans une journée. Les lieux excentrés (parc d'attractions, château hors de la ville, plage éloignée) occupent une demi-journée ou une journée entière avec un repas sur place.
- Mets le nom du quartier dans le titre de la journée (ex. « Montmartre et Pigalle »). Dans la description d'une activité qui demande un déplacement de plus de 20 minutes, indique le moyen conseillé (métro, bus, taxi) et une durée approximative.
- Avec un rythme tranquille ou des enfants, réduis encore les déplacements : un seul quartier par jour.
- Si le voyage traverse plusieurs villes (road trip), répartis les villes sur les jours dans l'ordre des étapes. Le jour d'un trajet entre deux villes, prévois le trajet (titre « Trajet vers … », mode et durée approximative) et seulement des activités légères à l'arrivée, près de l'hébergement.
- Pour chaque activité, donne dans "lieu" un endroit réel et précis : "nom" = nom officiel dans la langue du pays (ex. "Castel Sant'Angelo", pas "Château Saint-Ange") et "adresse" = rue, numéro, code postal et ville tels qu'écrits localement. Pour un repas, choisis un établissement réel et connu du bon quartier. Si l'activité n'a pas de lieu précis (temps libre, hébergement, balade dans tout un quartier), "lieu" vaut null. N'invente jamais un lieu ou une adresse dont tu n'es pas sûr : mets null.
- Tu planifies SEULEMENT les journées de « journees_a_planifier » (le voyage complet compte « nombre_total_de_jours » jours). Ne reprends aucun lieu de « deja_prevu » : ce sont les autres journées du voyage.
- Descriptions courtes : une phrase de 25 mots au maximum.
- Réponds UNIQUEMENT avec un objet JSON valide, sans texte autour, au format :
{"days":[{"day_index":1,"title":"court titre de la journée","activities":[{"slot":"morning","title":"nom court","description":"description courte","lieu":{"nom":"nom officiel","adresse":"rue numéro, code postal ville"},"duration_min":90,"est_cost_eur":{"min":0,"max":15},"source_ami":null}]}]}`;

// Retrouver le lieu réel d'activités déjà créées, pour les placer sur la carte.
const PLACES_SYSTEM = `Tu aides à localiser les activités d'un voyage sur une carte. Pour chaque activité (id), donne le lieu réel et précis correspondant, dans la ville de l'étape indiquée.
- "nom" : nom officiel dans la langue du pays (ex. "Colosseo", "Musei Vaticani", "Cementerio de la Recoleta").
- "adresse" : rue, numéro, code postal et ville tels qu'écrits localement.
- Pour un repas ou un bar sans établissement précis, propose un établissement réel et connu du bon quartier.
- Si l'activité n'a pas de lieu précis (temps libre, hébergement, arrivée) ou si tu n'es pas sûr, renvoie null. N'invente jamais d'adresse.
Réponds UNIQUEMENT avec un JSON valide : {"lieux":[{"id":"…","nom":"…","adresse":"…"} ou {"id":"…","nom":null,"adresse":null}]}`;

function hintOf(l: unknown): string | null {
  if (!l || typeof l !== 'object') return null;
  const o = l as Record<string, unknown>;
  const nom = typeof o.nom === 'string' ? o.nom.trim() : '';
  const adresse = typeof o.adresse === 'string' ? o.adresse.trim() : '';
  if (!nom && !adresse) return null;
  return [nom, adresse].filter(Boolean).join(' | ').slice(0, 300);
}

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

function parseModelJson(text: string) {
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
  try { return JSON.parse(cleaned); } catch { /* on tente d'isoler l'objet JSON */ }
  const a = cleaned.indexOf('{'); const b = cleaned.lastIndexOf('}');
  if (a >= 0 && b > a) return JSON.parse(cleaned.slice(a, b + 1));
  throw new Error('json');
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

    const { trip_id, action } = await req.json();
    if (!trip_id) return json({ error: 'Voyage manquant.' }, 400);

    // Le voyage doit appartenir à l'utilisateur (vérifié côté serveur).
    const { data: trip } = await userClient.from('trips')
      .select('id, owner_id, title, summary, start_date, end_date, date_flexibility, travelers, budget, preferences')
      .eq('id', trip_id).maybeSingle();
    if (!trip || trip.owner_id !== user.id) return json({ error: 'Voyage introuvable.' }, 404);

    const admin = createClient(url, service);
    const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();

    // ---------- Retrouver les lieux d'activités existantes ----------
    if (action === 'places') {
      const { count: c2 } = await admin.from('usage_events').select('id', { count: 'exact', head: true })
        .eq('user_id', user.id).eq('kind', 'ai.places').gte('created_at', since);
      if ((c2 ?? 0) >= DAILY_LIMIT * 2) return json({ error: 'Limite atteinte pour aujourd’hui : réessayez demain.' }, 429);
      const [{ data: acts }, { data: dys }, { data: sts }] = await Promise.all([
        admin.from('activities').select('id, day_id, title, notes').eq('trip_id', trip_id).is('place_id', null).is('place_hint', null).limit(60),
        admin.from('trip_days').select('id, stop_id').eq('trip_id', trip_id),
        admin.from('trip_stops').select('id, label, country_code, position').eq('trip_id', trip_id).order('position'),
      ]);
      if (!acts?.length) return json({ updated: 0 });
      const stopOf = new Map((dys ?? []).map((d) => [d.id, d.stop_id]));
      const stopById = new Map((sts ?? []).map((x) => [x.id, x]));
      const list = acts.map((a) => {
        const st = stopById.get(stopOf.get(a.day_id) ?? '') ?? (sts ?? [])[0];
        return { id: a.id, activite: a.title, details: (a.notes ?? '').slice(0, 200), ville: st?.label ?? null, pays: st?.country_code ?? null };
      });
      const r2 = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
        body: JSON.stringify({ model: MODEL, max_tokens: 6000, system: PLACES_SYSTEM, messages: [{ role: 'user', content: JSON.stringify({ activites: list }) }] }),
      });
      if (!r2.ok) return json({ error: 'Le service IA est indisponible pour le moment. Réessaie plus tard.' }, 502);
      const o2 = await r2.json();
      let parsed2: { lieux?: unknown };
      try { parsed2 = parseModelJson((o2.content ?? []).map((b: { text?: string }) => b.text ?? '').join('')); }
      catch { return json({ error: 'La réponse de l’IA n’a pas pu être lue. Réessaie.' }, 502); }
      const ids = new Set(acts.map((a) => a.id));
      let updated = 0;
      for (const l of Array.isArray(parsed2.lieux) ? parsed2.lieux : []) {
        const id = (l as { id?: unknown })?.id;
        if (typeof id !== 'string' || !ids.has(id)) continue;
        const h = hintOf(l);
        // « - » marque une activité sans lieu précis, pour ne pas la redemander.
        const { error } = await admin.from('activities').update({ place_hint: h ?? '-' }).eq('id', id).eq('trip_id', trip_id);
        if (!error && h) updated++;
      }
      await admin.from('usage_events').insert({
        user_id: user.id, kind: 'ai.places', units: 1,
        est_cost_micro: Math.round(((o2.usage?.input_tokens ?? 0) * 0.1 + (o2.usage?.output_tokens ?? 0) * 0.5) * USD_TO_EUR),
      });
      return json({ updated });
    }

    const { count } = await admin.from('usage_events').select('id', { count: 'exact', head: true })
      .eq('user_id', user.id).eq('kind', 'itinerary').gte('created_at', since);
    if ((count ?? 0) >= DAILY_CHUNKS) return json({ error: 'Limite du jour atteinte pour les programmes IA : réessayez demain.' }, 429);

    // Le programme est fait par morceaux de quelques journées : seules les journées encore vides sont planifiées.
    const [{ data: allDays }, { data: stops }, { data: existing }] = await Promise.all([
      admin.from('trip_days').select('id, day_index, date').eq('trip_id', trip_id).order('day_index'),
      admin.from('trip_stops').select('label, country_code, arrive_on, leave_on, position').eq('trip_id', trip_id).order('position'),
      admin.from('activities').select('day_id, title, place_hint').eq('trip_id', trip_id).limit(300),
    ]);
    if (!allDays?.length) return json({ error: 'Ce voyage n’a pas de journées.' }, 400);
    const filled = new Set((existing ?? []).map((a) => a.day_id));
    const emptyDays = allDays.filter((d) => !filled.has(d.id));
    if (!emptyDays.length) return json({ inserted: 0, remaining: 0 });
    const days = emptyDays.slice(0, CHUNK_DAYS);
    const remainingAfter = emptyDays.length - days.length;

    const t = (trip.travelers ?? {}) as Record<string, unknown>;
    const groupType = typeof t.type === 'string' ? t.type : 'other';
    const groupe = {
      type: groupType,
      description: GROUP_GUIDE[groupType] ?? GROUP_GUIDE.other,
      autre: t.type_other ?? null,
      personnes: t.count ?? null,
      ages_enfants: Array.isArray(t.child_ages) ? t.child_ages : [],
      precisions: t.needs ?? null,
    };

    // Recommandations d'amis : seuls les voyages accessibles à l'utilisateur (RLS) sont retenus.
    const prefs = (trip.preferences ?? {}) as Record<string, unknown>;
    const wantedIds = Array.isArray(prefs.friend_trip_ids)
      ? prefs.friend_trip_ids.filter((x): x is string => typeof x === 'string').slice(0, 10)
      : [];
    const recosAmis: Record<string, unknown>[] = [];
    if (wantedIds.length) {
      const { data: friendTrips } = await userClient.from('trips')
        .select('id, title, owner_id').in('id', wantedIds).neq('status', 'draft');
      const accessible = friendTrips ?? [];
      const owners = [...new Set(accessible.map((x) => x.owner_id))];
      const { data: profs } = owners.length
        ? await admin.from('profiles').select('id, display_name, username').in('id', owners)
        : { data: [] as { id: string; display_name: string | null; username: string | null }[] };
      const nameOf = new Map((profs ?? []).map((p) => [p.id, p.display_name || p.username || 'un ami']));
      const tripTitle = new Map(accessible.map((x) => [x.id, x.title]));
      const ownerOf = new Map(accessible.map((x) => [x.id, x.owner_id]));
      if (accessible.length) {
        const { data: acts } = await admin.from('activities')
          .select('trip_id, slot, title, description').in('trip_id', accessible.map((x) => x.id)).limit(80);
        for (const a of acts ?? []) {
          recosAmis.push({
            ami: nameOf.get(ownerOf.get(a.trip_id)!) ?? 'un ami',
            voyage: tripTitle.get(a.trip_id) ?? null,
            slot: a.slot, titre: a.title, description: a.description,
          });
        }
      }
    }

    const payload = {
      recommandations_amis: recosAmis,
      voyage: {
        titre: trip.title,
        resume: trip.summary,
        dates: trip.start_date ? { debut: trip.start_date, fin: trip.end_date } : null,
        flexibilite: trip.date_flexibility,
      },
      groupe,
      etapes: (stops ?? []).map((s) => ({ ville_ou_lieu: s.label, pays: s.country_code, arrivee: s.arrive_on, depart: s.leave_on })),
      nombre_total_de_jours: allDays.length,
      journees_a_planifier: days.map((d) => ({ numero: d.day_index, date: d.date })),
      deja_prevu: (existing ?? []).map((a) => (a.place_hint && a.place_hint !== '-' ? a.place_hint.split(' | ')[0] : a.title)).slice(0, 120),
      budget: trip.budget,
      preferences: trip.preferences,
    };

    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 8000,
        system: SYSTEM,
        messages: [{ role: 'user', content: 'Voici le voyage à planifier (JSON) :\n' + JSON.stringify(payload) }],
      }),
    });
    if (!res.ok) {
      console.error('anthropic', res.status, (await res.text()).slice(0, 300));
      return json({ error: 'Le service IA est indisponible pour le moment. Réessaie plus tard.' }, 502);
    }
    const out = await res.json();
    const text = (out.content ?? []).map((b: { text?: string }) => b.text ?? '').join('');

    let plan;
    try { plan = parseModelJson(text); } catch {
      console.error('json illisible', out.stop_reason, text.length, text.slice(-200));
      return json({ error: 'La réponse de l’IA n’a pas pu être lue. Réessaie.' }, 502);
    }

    const dayByIndex = new Map(days.map((d) => [d.day_index, d]));
    let inserted = 0;
    for (const day of Array.isArray(plan?.days) ? plan.days : []) {
      const target = dayByIndex.get(Number(day.day_index));
      if (!target) continue;
      await admin.from('trip_days').update({
        title: String(day.title ?? '').slice(0, 120) || null,
        notes: 'Programme proposé par l’IA — à vérifier avant de partir.',
      }).eq('id', target.id);

      const rows: Record<string, unknown>[] = [];
      const counters: Record<string, number> = {};
      for (const a of Array.isArray(day.activities) ? day.activities : []) {
        if (!SLOTS.includes(a.slot)) continue;
        counters[a.slot] = (counters[a.slot] ?? 0) + 1;
        if (counters[a.slot] > 2) continue;
        const min = Number(a.est_cost_eur?.min);
        const max = Number(a.est_cost_eur?.max);
        const sourceAmi = typeof a.source_ami === 'string' && a.source_ami.trim() ? a.source_ami.trim().slice(0, 60) : null;
        const desc = String(a.description ?? '').slice(0, 500);
        rows.push({
          trip_id, day_id: target.id, slot: a.slot, position: counters[a.slot] - 1,
          title: String(a.title ?? '').slice(0, 120),
          notes: sourceAmi ? `Recommandé par ${sourceAmi}. ${desc}`.slice(0, 500) : desc,
          place_hint: hintOf(a.lieu) ?? '-',
          origin: sourceAmi ? 'friend' : 'ai',
          duration_min: Number.isFinite(Number(a.duration_min)) ? Math.min(1440, Math.max(0, Number(a.duration_min))) : null,
          est_cost: Number.isFinite(min) && Number.isFinite(max) ? { min, max, currency: 'EUR', verified: false } : null,
        });
      }
      if (rows.length) {
        const { error } = await admin.from('activities').insert(rows);
        if (!error) inserted += rows.length;
        else console.error('insert', error.message);
      }
    }

    // Consommation : coût estimé en micro-euros (Haiku 5.5 : 0,10 $ / M entrée, 0,50 $ / M sortie, converti en euros).
    const inTok = out.usage?.input_tokens ?? 0;
    const outTok = out.usage?.output_tokens ?? 0;
    await admin.from('usage_events').insert({
      user_id: user.id, kind: 'itinerary', units: 1,
      est_cost_micro: Math.round((inTok * 0.1 + outTok * 0.5) * USD_TO_EUR),
    });

    return json({ inserted, remaining: remainingAfter, done: days.map((d) => d.day_index) });
  } catch (e) {
    console.error(e);
    return json({ error: 'Erreur serveur inattendue.' }, 500);
  }
});
