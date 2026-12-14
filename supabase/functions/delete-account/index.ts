// Supabase Edge Function — suppression définitive du compte (RGPD).
// La clé service_role reste côté serveur (secret Supabase), jamais dans l'app.
import { createClient } from 'jsr:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: cors });

  const url = Deno.env.get('SUPABASE_URL')!;
  const jwt = req.headers.get('Authorization')?.replace('Bearer ', '');
  if (!jwt) return new Response('Unauthorized', { status: 401, headers: cors });

  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data: { user }, error } = await admin.auth.getUser(jwt);
  if (error || !user) return new Response('Unauthorized', { status: 401, headers: cors });

  // 1. Fichiers : avatar, couvertures et photos des publications de l'utilisateur
  const { data: trips } = await admin.from('trips').select('id').eq('owner_id', user.id);
  const { data: posts } = await admin.from('posts').select('id').eq('author_id', user.id);
  const folders: [string, string][] = [
    ['avatars', user.id],
    ...(trips ?? []).map((t) => ['trip-covers', t.id] as [string, string]),
    ...(trips ?? []).map((t) => ['trip-photos', t.id] as [string, string]),
    ...(posts ?? []).map((p) => ['post-photos', p.id] as [string, string]),
    ['stories', user.id],
  ];
  for (const [bucket, folder] of folders) {
    const { data: files } = await admin.storage.from(bucket).list(folder, { limit: 1000 });
    if (files?.length) await admin.storage.from(bucket).remove(files.map((f) => `${folder}/${f.name}`));
  }
  // Photos envoyées dans les messages privés (dossier = conversation, donc on supprime fichier par fichier)
  const { data: dmPhotos } = await admin.from('dm_messages').select('photo_path').eq('sender_id', user.id).not('photo_path', 'is', null);
  const dmPaths = (dmPhotos ?? []).map((m) => m.photo_path as string);
  if (dmPaths.length) await admin.storage.from('dm-photos').remove(dmPaths);

  // 2. Compte : la suppression en cascade efface toutes les données liées
  const { error: delErr } = await admin.auth.admin.deleteUser(user.id);
  if (delErr) return new Response(delErr.message, { status: 500, headers: cors });
  return new Response(JSON.stringify({ deleted: true }), { headers: { ...cors, 'Content-Type': 'application/json' } });
});
