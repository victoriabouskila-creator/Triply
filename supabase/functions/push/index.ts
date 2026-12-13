// Notifications sur le téléphone (Web Push, gratuit).
// - GET  : renvoie la clé publique dont l'appli a besoin pour s'abonner.
// - POST : appelé uniquement par la base de données (en-tête secret) pour envoyer une notification à une personne.
// Les clés sont créées ici à la première utilisation et rangées dans la table privée push_private :
// la clé privée n'apparaît jamais ailleurs.
import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

async function config() {
  const { data } = await db.from('push_private').select('vapid_public, vapid_private, hook_secret').eq('id', 1).maybeSingle();
  if (data?.vapid_public && data?.vapid_private) return data;
  const keys = webpush.generateVAPIDKeys();
  const row = { id: 1, vapid_public: keys.publicKey, vapid_private: keys.privateKey, hook_secret: crypto.randomUUID() + crypto.randomUUID() };
  // « ignoreDuplicates » : si deux appels arrivent en même temps, on garde les premières clés.
  await db.from('push_private').upsert(row, { onConflict: 'id', ignoreDuplicates: true });
  const { data: again } = await db.from('push_private').select('vapid_public, vapid_private, hook_secret').eq('id', 1).single();
  return again!;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const cfg = await config();
    if (req.method === 'GET') return json({ publicKey: cfg.vapid_public });
    if (req.method !== 'POST') return json({ error: 'méthode' }, 405);

    if (req.headers.get('x-hook-secret') !== cfg.hook_secret) return json({ error: 'interdit' }, 403);
    const { user_id, title, body, url, tag } = await req.json();
    if (!user_id || !title) return json({ error: 'incomplet' }, 400);

    webpush.setVapidDetails('mailto:contact@friendtrip.fr', cfg.vapid_public, cfg.vapid_private);
    const { data: subs } = await db.from('push_subscriptions').select('endpoint, p256dh, auth').eq('user_id', user_id);
    const payload = JSON.stringify({ title, body: body ?? '', url: url ?? '/', tag });
    let sent = 0;
    for (const s of subs ?? []) {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 86400 });
        sent++;
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        // Abonnement expiré ou supprimé par le téléphone : on l'oublie.
        if (code === 404 || code === 410) await db.from('push_subscriptions').delete().eq('endpoint', s.endpoint);
        else console.error('push', code, (e as Error).message);
      }
    }
    return json({ sent });
  } catch (e) {
    console.error(e);
    return json({ error: 'erreur' }, 500);
  }
});
