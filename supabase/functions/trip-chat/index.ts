import { createClient } from 'npm:@supabase/supabase-js@2';

// Chat IA de modification d'un voyage (Claude Haiku 5.5, clé ANTHROPIC_API_KEY).
// L'IA ne modifie jamais directement : elle propose des opérations ciblées, validées ici,
// que le propriétaire applique ou refuse. Chaque application enregistre une version restaurable.
const MODEL = 'claude-haiku-5-5';
const DAILY_LIMIT = 5;
const MAX_OPS = 10;
const SLOTS = ['morning', 'lunch', 'afternoon', 'dinner', 'evening'];
const USD_TO_EUR = 0.92;

const SYSTEM = `Tu es l'assistant de voyage Triply. Tu aides le propriétaire à modifier SON voyage existant, en français.

Règles strictes :
- Propose seulement les modifications demandées. Ne régénère pas tout le voyage pour un petit changement.
- Ne modifie que les activités et journées présentes dans le contexte. Utilise exactement leurs identifiants (id).
- N'invente jamais d'horaire d'ouverture, de disponibilité, de réservation ni de prix garanti. Les estimations de coût sont indicatives.
- Ne prétends jamais qu'une modification est faite : tu proposes, le propriétaire valide.
- Si la demande est impossible avec les opérations disponibles (ajouter une journée, mettre un ami en source, réserver), dis-le dans reply et ne propose pas d'opération.
- Réponds UNIQUEMENT avec un objet JSON valide, sans texte autour, au format :
{"reply":"réponse courte en français","operations":[...]}

Opérations autorisées :
- {"op":"update_activity","id":"<id existant>","fields":{"title":"...","description":"...","slot":"morning|lunch|afternoon|dinner|evening","duration_min":90}}  (fields : seulement les champs à changer)
- {"op":"delete_activity","id":"<id existant>"}
- {"op":"add_activity","day_index":1,"slot":"morning|lunch|afternoon|dinner|evening","title":"nom court","description":"description courte","duration_min":90,"est_cost_eur":{"min":0,"max":15}}

S'il n'y a rien à modifier, renvoie "operations":[].`;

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

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : undefined);
const num = (v: unknown, min: number, max: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : undefined;
};

// Ne garde que les opérations valides, sur des éléments qui existent dans le contexte.
function validateOps(raw: unknown, activityIds: Set<string>, dayIndexes: Set<number>) {
  const list = Array.isArray(raw) ? raw.slice(0, MAX_OPS) : [];
  const out: Record<string, unknown>[] = [];
  for (const o of list as Record<string, unknown>[]) {
    if (!o || typeof o !== 'object') continue;
    if (o.op === 'update_activity' && typeof o.id === 'string' && activityIds.has(o.id)) {
      const f = (o.fields ?? {}) as Record<string, unknown>;
      const fields: Record<string, unknown> = {};
      const title = str(f.title, 120); if (title) fields.title = title;
      const description = str(f.description, 500); if (description !== undefined) fields.description = description;
      if (typeof f.slot === 'string' && SLOTS.includes(f.slot)) fields.slot = f.slot;
      const dur = num(f.duration_min, 0, 1440); if (dur !== undefined) fields.duration_min = dur;
      if (Object.keys(fields).length) out.push({ op: 'update_activity', id: o.id, fields });
    } else if (o.op === 'delete_activity' && typeof o.id === 'string' && activityIds.has(o.id)) {
      out.push({ op: 'delete_activity', id: o.id });
    } else if (o.op === 'add_activity' && dayIndexes.has(Number(o.day_index)) && typeof o.slot === 'string' && SLOTS.includes(o.slot)) {
      const title = str(o.title, 120);
      if (!title) continue;
      const cost = (o.est_cost_eur ?? {}) as Record<string, unknown>;
      const min = num(cost.min, 0, 10000); const max = num(cost.max, 0, 10000);
      out.push({
        op: 'add_activity', day_index: Number(o.day_index), slot: o.slot, title,
        description: str(o.description, 500) ?? null,
        duration_min: num(o.duration_min, 0, 1440) ?? null,
        est_cost: min !== undefined && max !== undefined ? { min, max, currency: 'EUR', verified: false } : null,
      });
    }
  }
  return out;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const url = Deno.env.get('SUPABASE_URL')!;
    const anon = Deno.env.get('SUPABASE_ANON_KEY')!;
    const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const apiKey = Deno.env.get('ANTHROPIC_API_KEY');

    const auth = req.headers.get('Authorization') ?? '';
    const userClient = createClient(url, anon, { global: { headers: { Authorization: auth } } });
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) return json({ error: 'Connecte-toi pour continuer.' }, 401);

    const body = await req.json();
    const action = String(body.action ?? '');
    const admin = createClient(url, service);

    // Vérifie que l'utilisateur possède le voyage concerné (jamais par simple lecture).
    async function ownTrip(tripId: string) {
      const { data } = await admin.from('trips').select('id, owner_id, title, start_date, end_date, travelers, budget, preferences').eq('id', tripId).maybeSingle();
      return data && data.owner_id === user!.id ? data : null;
    }

    async function conversationFor(tripId: string) {
      const { data: found } = await admin.from('ai_conversations').select('id').eq('trip_id', tripId).eq('user_id', user!.id).maybeSingle();
      if (found) return found.id as string;
      const { data: created, error } = await admin.from('ai_conversations').insert({ trip_id: tripId, user_id: user!.id }).select('id').single();
      if (error) throw new Error(error.message);
      return created.id as string;
    }

    // Photographie du programme, restaurable plus tard.
    async function snapshot(tripId: string, reason: string) {
      const { data: rows } = await admin.from('activities').select('*').eq('trip_id', tripId);
      await admin.from('itinerary_versions').insert({ trip_id: tripId, created_by: user!.id, reason, snapshot: { activities: rows ?? [] } });
    }

    async function loadContext(tripId: string) {
      const trip = await ownTrip(tripId);
      if (!trip) return null;
      const [{ data: days }, { data: acts }, { data: stops }] = await Promise.all([
        admin.from('trip_days').select('id, day_index, date, title').eq('trip_id', tripId).order('day_index'),
        admin.from('activities').select('id, day_id, slot, title, description, duration_min, est_cost, origin').eq('trip_id', tripId),
        admin.from('trip_stops').select('label, country_code, arrive_on, leave_on, position').eq('trip_id', tripId).order('position'),
      ]);
      return { trip, days: days ?? [], acts: acts ?? [], stops: stops ?? [] };
    }

    if (action === 'chat') {
      const tripId = String(body.trip_id ?? '');
      const message = str(body.message, 1000) ?? '';
      if (!tripId || message.length < 2) return json({ error: 'Écrivez votre demande.' }, 400);
      if (!apiKey) return json({ error: 'La clé IA n’est pas configurée sur le serveur.' }, 500);

      const ctx = await loadContext(tripId);
      if (!ctx) return json({ error: 'Voyage introuvable.' }, 404);

      const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
      const { count } = await admin.from('usage_events').select('id', { count: 'exact', head: true })
        .eq('user_id', user.id).eq('kind', 'ai.edit').gte('created_at', since);
      if ((count ?? 0) >= DAILY_LIMIT) return json({ error: `Limite atteinte : ${DAILY_LIMIT} demandes de modification par jour.` }, 429);

      const payload = {
        voyage: { titre: ctx.trip.title, dates: [ctx.trip.start_date, ctx.trip.end_date], voyageurs: ctx.trip.travelers, budget: ctx.trip.budget, preferences: ctx.trip.preferences },
        etapes: ctx.stops,
        journees: ctx.days.map((d) => ({
          day_index: d.day_index, date: d.date, titre: d.title,
          activites: ctx.acts.filter((a) => a.day_id === d.id).map((a) => ({
            id: a.id, slot: a.slot, titre: a.title, description: a.description, duree_min: a.duration_min, cout: a.est_cost, origine: a.origin,
          })),
        })),
        demande: message,
      };

      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
        body: JSON.stringify({
          model: MODEL, max_tokens: 3000, system: SYSTEM,
          messages: [{ role: 'user', content: 'Voyage et demande (JSON) :\n' + JSON.stringify(payload) }],
        }),
      });
      if (!res.ok) return json({ error: 'Le service IA est indisponible pour le moment. Réessayez plus tard.' }, 502);
      const out = await res.json();
      const raw = (out.content ?? []).map((b: { text?: string }) => b.text ?? '').join('');

      let parsed: { reply?: unknown; operations?: unknown };
      try { parsed = parseModelJson(raw); } catch { return json({ error: 'La réponse de l’IA n’a pas pu être lue. Réessayez.' }, 502); }
      const reply = str(parsed.reply, 1000) || 'Je n’ai pas de modification à proposer.';
      const ops = validateOps(parsed.operations, new Set(ctx.acts.map((a) => a.id)), new Set(ctx.days.map((d) => d.day_index)));

      const conversationId = await conversationFor(tripId);
      await admin.from('ai_messages').insert({ conversation_id: conversationId, role: 'user', content: message });
      const { data: asst, error: ae } = await admin.from('ai_messages').insert({
        conversation_id: conversationId, role: 'assistant', content: reply,
        proposal: ops.length ? { operations: ops } : null,
        proposal_status: ops.length ? 'proposed' : null,
      }).select('id').single();
      if (ae) return json({ error: ae.message }, 500);

      const inTok = out.usage?.input_tokens ?? 0;
      const outTok = out.usage?.output_tokens ?? 0;
      await admin.from('usage_events').insert({
        user_id: user.id, kind: 'ai.edit', units: 1,
        est_cost_micro: Math.round((inTok * 0.1 + outTok * 0.5) * USD_TO_EUR),
      });
      return json({ conversation_id: conversationId, message_id: asst.id, reply, operations: ops });
    }

    if (action === 'apply') {
      const messageId = String(body.message_id ?? '');
      const { data: msg } = await admin.from('ai_messages').select('id, conversation_id, proposal, proposal_status').eq('id', messageId).maybeSingle();
      if (!msg || msg.proposal_status !== 'proposed') return json({ error: 'Cette proposition n’est plus disponible.' }, 409);
      const { data: conv } = await admin.from('ai_conversations').select('trip_id, user_id').eq('id', msg.conversation_id).maybeSingle();
      if (!conv || conv.user_id !== user.id) return json({ error: 'Proposition introuvable.' }, 404);
      const ctx = await loadContext(conv.trip_id);
      if (!ctx) return json({ error: 'Voyage introuvable.' }, 404);

      // Revalide contre l'état actuel : des éléments peuvent avoir été supprimés depuis.
      const ops = validateOps((msg.proposal as { operations?: unknown })?.operations, new Set(ctx.acts.map((a) => a.id)), new Set(ctx.days.map((d) => d.day_index)));
      if (ops.length === 0) return json({ error: 'Plus rien à appliquer : le programme a changé.' }, 409);

      await snapshot(conv.trip_id, 'Avant modification par le chat IA');
      const dayByIndex = new Map(ctx.days.map((d) => [d.day_index, d]));
      let applied = 0;
      for (const o of ops) {
        if (o.op === 'update_activity') {
          const { error } = await admin.from('activities').update(o.fields as Record<string, unknown>).eq('id', o.id as string).eq('trip_id', conv.trip_id);
          if (!error) applied++;
        } else if (o.op === 'delete_activity') {
          const { error } = await admin.from('activities').delete().eq('id', o.id as string).eq('trip_id', conv.trip_id);
          if (!error) applied++;
        } else if (o.op === 'add_activity') {
          const day = dayByIndex.get(o.day_index as number);
          if (!day) continue;
          const position = ctx.acts.filter((a) => a.day_id === day.id && a.slot === o.slot).length + 1;
          const { error } = await admin.from('activities').insert({
            trip_id: conv.trip_id, day_id: day.id, slot: o.slot, position, title: o.title,
            description: o.description, duration_min: o.duration_min, est_cost: o.est_cost,
            origin: 'ai', notes: 'Ajouté par le chat IA : à vérifier.',
          });
          if (!error) applied++;
        }
      }
      await admin.from('ai_messages').update({ proposal_status: 'applied' }).eq('id', messageId);
      return json({ applied });
    }

    if (action === 'reject') {
      const messageId = String(body.message_id ?? '');
      const { data: msg } = await admin.from('ai_messages').select('conversation_id').eq('id', messageId).maybeSingle();
      if (!msg) return json({ error: 'Proposition introuvable.' }, 404);
      const { data: conv } = await admin.from('ai_conversations').select('user_id').eq('id', msg.conversation_id).maybeSingle();
      if (!conv || conv.user_id !== user.id) return json({ error: 'Proposition introuvable.' }, 404);
      await admin.from('ai_messages').update({ proposal_status: 'rejected' }).eq('id', messageId);
      return json({ ok: true });
    }

    if (action === 'restore') {
      const versionId = String(body.version_id ?? '');
      const { data: ver } = await admin.from('itinerary_versions').select('trip_id, snapshot').eq('id', versionId).maybeSingle();
      if (!ver || !(await ownTrip(ver.trip_id))) return json({ error: 'Version introuvable.' }, 404);
      const rows = ((ver.snapshot as { activities?: Record<string, unknown>[] })?.activities ?? []) as Record<string, unknown>[];

      await snapshot(ver.trip_id, 'Avant restauration d’une version');
      const keep = new Set(rows.map((r) => r.id as string));
      const { data: current } = await admin.from('activities').select('id').eq('trip_id', ver.trip_id);
      const toDelete = (current ?? []).map((r) => r.id as string).filter((id) => !keep.has(id));
      if (toDelete.length) await admin.from('activities').delete().in('id', toDelete);
      if (rows.length) {
        const { error } = await admin.from('activities').upsert(rows);
        if (error) return json({ error: error.message }, 500);
      }
      return json({ restored: rows.length, removed: toDelete.length });
    }

    return json({ error: 'Action inconnue.' }, 400);
  } catch (e) {
    return json({ error: 'Erreur inattendue. Réessayez.', detail: String(e) }, 500);
  }
});
