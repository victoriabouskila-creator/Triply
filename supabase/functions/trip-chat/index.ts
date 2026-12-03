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
- Si la demande est impossible avec les opérations disponibles (ajouter une journée, réserver), dis-le dans reply et ne propose pas d'opération.
- Adresses des amis : tu ne peux utiliser QUE la liste « adresses_amis » fournie (chaque élément a une référence « ref »). Pour ajouter l'une d'elles, utilise l'opération add_friend avec sa ref.
- Ne dis jamais qu'un ami recommande un lieu qui n'est pas dans cette liste. Si l'utilisateur cite un ami ou un lieu absent de la liste, réponds qu'aucune adresse partagée de cet ami n'est accessible pour ce voyage, sans rien inventer.
- Quand une demande vise « le rooftop d'Emma », « le brunch de Sarah », etc., cherche l'élément correspondant (ami + type de lieu) dans la liste. S'il y en a plusieurs, propose le plus pertinent et cite les autres dans reply.
- Distances : quand tu ajoutes ou remplaces un lieu, choisis-le près des autres activités de la même journée (idéalement 15 minutes à pied, au plus environ 30 minutes de transport). Si le lieu demandé est loin, place-le le jour dont le quartier est le plus proche, ou signale la distance dans reply.
- Place une adresse d'ami au moment logique de la journée (brunch le matin ou le midi, rooftop ou bar le soir…) et le jour où elle s'intègre le mieux, sauf si l'utilisateur précise.
- Réponds UNIQUEMENT avec un objet JSON valide, sans texte autour, au format :
{"reply":"réponse courte en français","operations":[...]}

Opérations autorisées :
- {"op":"update_activity","id":"<id existant>","fields":{"title":"...","description":"...","slot":"morning|lunch|afternoon|dinner|evening","duration_min":90}}  (fields : seulement les champs à changer)
- {"op":"delete_activity","id":"<id existant>"}
- {"op":"add_activity","day_index":1,"slot":"morning|lunch|afternoon|dinner|evening","title":"nom court","description":"description courte","duration_min":90,"est_cost_eur":{"min":0,"max":15}}
- {"op":"add_friend","ref":"A1","day_index":1,"slot":"morning|lunch|afternoon|dinner|evening"}  (ref : une référence de adresses_amis ; le nom, la description et l'ami viennent de la liste, pas de toi)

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

// Adresse partagée par un ami, lue avec les droits de l'utilisateur (jamais un voyage privé auquel il n'a pas accès).
type FriendItem = {
  ref: string; kind: 'reco' | 'activity'; source_id: string; ami: string; voyage: string | null; source_trip_id: string | null;
  title: string; description: string | null; place_id: string | null; recommendation_id: string | null; lieu: string | null;
};

// Ne garde que les opérations valides, sur des éléments qui existent dans le contexte.
function validateOps(raw: unknown, activityIds: Set<string>, dayIndexes: Set<number>, friends: Map<string, FriendItem> = new Map(), storedProposal = false) {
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
    } else if (o.op === 'add_friend' && typeof o.ref === 'string' && friends.has(o.ref) && dayIndexes.has(Number(o.day_index)) && typeof o.slot === 'string' && SLOTS.includes(o.slot)) {
      const f = friends.get(o.ref)!;
      out.push({
        op: 'add_friend', day_index: Number(o.day_index), slot: o.slot, title: f.title, ami: f.ami,
        source: { kind: f.kind, id: f.source_id }, description: f.description, place_id: f.place_id,
        recommendation_id: f.recommendation_id, voyage: f.voyage,
      });
    } else if (storedProposal && o.op === 'add_friend' && o.source && typeof o.title === 'string' && dayIndexes.has(Number(o.day_index))) {
      // Proposition déjà validée par le serveur et enregistrée : jamais accepté depuis la réponse de l'IA. Revérifiée plus bas avec les droits actuels.
      out.push(o);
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

    // Adresses des amis pour les destinations du voyage : recommandations partagées et activités de leurs voyages.
    // Toutes les lectures passent par userClient : les règles de confidentialité de la base s'appliquent.
    async function loadFriendItems(stops: { label: string; country_code: string | null }[]) {
      const items: FriendItem[] = [];
      const { data: fr } = await userClient.from('friendships').select('requester_id, addressee_id')
        .eq('status', 'accepted').or(`requester_id.eq.${user!.id},addressee_id.eq.${user!.id}`);
      const friendIds = [...new Set((fr ?? []).map((f) => (f.requester_id === user!.id ? f.addressee_id : f.requester_id)))];
      const countries = [...new Set(stops.map((x) => x.country_code).filter((c): c is string => !!c))];
      if (!friendIds.length || !countries.length) return items;
      const { data: profs } = await userClient.from('profiles').select('id, display_name, username').in('id', friendIds);
      const nameOf = new Map((profs ?? []).map((p) => [p.id, p.display_name || p.username || 'un ami']));

      const { data: recos } = await userClient.from('recommendations')
        .select('id, author_id, comment, source_trip_id, place:places(id, name, address, country_code, category), source:trips(title)')
        .in('author_id', friendIds).limit(200);
      for (const r of (recos ?? []) as unknown as { id: string; author_id: string; comment: string | null; source_trip_id: string | null; place: { id: string; name: string; address: string | null; country_code: string | null; category: string | null } | null; source: { title: string } | null }[]) {
        if (!r.place || !r.place.country_code || !countries.includes(r.place.country_code)) continue;
        items.push({
          ref: '', kind: 'reco', source_id: r.id, ami: nameOf.get(r.author_id) ?? 'un ami', voyage: r.source?.title ?? null,
          source_trip_id: r.source_trip_id, title: r.place.name, description: r.comment, place_id: r.place.id,
          recommendation_id: r.id, lieu: [r.place.category, r.place.address].filter(Boolean).join(' · ') || null,
        });
      }

      const { data: st } = await userClient.from('trip_stops').select('trip_id').in('country_code', countries).limit(300);
      const tripIds = [...new Set((st ?? []).map((x) => x.trip_id))];
      if (tripIds.length) {
        const { data: trips } = await userClient.from('trips').select('id, title, owner_id')
          .in('id', tripIds).in('owner_id', friendIds).neq('status', 'draft').limit(30);
        const tInfo = new Map((trips ?? []).map((t) => [t.id, t]));
        if (tInfo.size) {
          const { data: acts } = await userClient.from('activities')
            .select('id, trip_id, title, description, place_id, recommendation_id').in('trip_id', [...tInfo.keys()]).limit(150);
          const already = new Set(items.map((i) => i.recommendation_id));
          for (const a of acts ?? []) {
            if (a.recommendation_id && already.has(a.recommendation_id)) continue;
            const t = tInfo.get(a.trip_id)!;
            items.push({
              ref: '', kind: 'activity', source_id: a.id, ami: nameOf.get(t.owner_id) ?? 'un ami', voyage: t.title,
              source_trip_id: t.id, title: a.title, description: a.description, place_id: a.place_id, recommendation_id: null, lieu: null,
            });
          }
        }
      }
      return items.slice(0, 80).map((it, i) => ({ ...it, ref: `A${i + 1}` }));
    }

    // Au moment d'appliquer : l'adresse doit toujours être visible pour l'utilisateur.
    async function stillAccessible(src: { kind: string; id: string }) {
      const table = src.kind === 'reco' ? 'recommendations' : 'activities';
      const { data } = await userClient.from(table).select('id').eq('id', src.id).maybeSingle();
      return !!data;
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

      const friendItems = await loadFriendItems(ctx.stops);
      const friendMap = new Map(friendItems.map((f) => [f.ref, f]));
      const payload = {
        adresses_amis: friendItems.map((f) => ({ ref: f.ref, ami: f.ami, voyage: f.voyage, nom: f.title, description: f.description, lieu: f.lieu })),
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
      const ops = validateOps(parsed.operations, new Set(ctx.acts.map((a) => a.id)), new Set(ctx.days.map((d) => d.day_index)), friendMap);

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
      const ops = validateOps((msg.proposal as { operations?: unknown })?.operations, new Set(ctx.acts.map((a) => a.id)), new Set(ctx.days.map((d) => d.day_index)), new Map(), true);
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
        } else if (o.op === 'add_friend') {
          const day = dayByIndex.get(o.day_index as number);
          const src = o.source as { kind: string; id: string };
          if (!day || !src || !(await stillAccessible(src))) continue;
          const position = ctx.acts.filter((a) => a.day_id === day.id && a.slot === o.slot).length + 1;
          const { error } = await admin.from('activities').insert({
            trip_id: conv.trip_id, day_id: day.id, slot: o.slot, position, title: o.title,
            description: o.description ?? null, place_id: o.place_id ?? null,
            recommendation_id: o.recommendation_id ?? null, origin: 'friend',
            notes: `Recommandé par ${o.ami}${o.voyage ? ` (voyage « ${o.voyage} »)` : ''}`,
          });
          if (!error) applied++;
        }
      }
      if (applied === 0) return json({ error: 'Rien n’a pu être ajouté : l’adresse n’est plus accessible.' }, 409);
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
