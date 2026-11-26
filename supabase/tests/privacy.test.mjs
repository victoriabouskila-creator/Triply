// Tests automatisés des règles de confidentialité Triply.
// Lancement : npm run test:db   (nécessite un Postgres local, voir README)
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const here = dirname(fileURLToPath(import.meta.url));
const MIGRATIONS = join(here, '..', 'migrations');
const PGHOST = process.env.PGHOST ?? '/tmp';
const PGUSER = process.env.PGUSER ?? 'postgres';
const DB = 'triply_test';

let db;
const U = {}; // utilisateurs de test

async function admin(sql, params) { return db.query(sql, params); }

// Exécute une requête AVEC les droits d'un utilisateur (comme l'app via Supabase)
async function as(userId, sql, params = []) {
  await db.query('begin');
  try {
    if (userId) {
      await db.query('set local role authenticated');
      await db.query(`select set_config('request.jwt.claim.sub', $1, true)`, [userId]);
    } else {
      await db.query('set local role anon');
    }
    const r = await db.query(sql, params);
    await db.query('commit');
    return r;
  } catch (e) {
    await db.query('rollback');
    throw e;
  }
}
const rows = async (u, sql, p) => (await as(u, sql, p)).rows;
const count = async (u, sql, p) => (await as(u, sql, p)).rowCount;

async function newUser(name, meta = {}) {
  const r = await admin(
    `insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id`,
    [`${name}@test.triply`, { username: name, display_name: name, ...meta }]
  );
  return r.rows[0].id;
}
async function newTrip(owner, visibility, countries = ['IT']) {
  const t = (await as(owner,
    `insert into public.trips (owner_id, title, visibility, status) values ($1, $2, $3, 'planned') returning id`,
    [owner, `Voyage ${visibility}`, visibility])).rows[0].id;
  for (const [i, c] of countries.entries()) {
    await as(owner, `insert into public.trip_stops (trip_id, position, label, country_code) values ($1,$2,$3,$4)`,
      [t, i + 1, `Étape ${c}`, c]);
  }
  return t;
}
async function befriend(a, b) {
  await as(a, `insert into public.friendships (requester_id, addressee_id) values ($1,$2)`, [a, b]);
  await as(b, `update public.friendships set status='accepted' where requester_id=$1 and addressee_id=$2`, [a, b]);
}

before(async () => {
  const root = new pg.Client({ host: PGHOST, user: PGUSER, database: 'postgres' });
  await root.connect();
  await root.query(`drop database if exists ${DB}`);
  await root.query(`create database ${DB}`);
  await root.end();
  db = new pg.Client({ host: PGHOST, user: PGUSER, database: DB });
  await db.connect();
  await db.query(readFileSync(join(here, 'supabase_shim.sql'), 'utf8'));
  for (const f of readdirSync(MIGRATIONS).filter((f) => f.endsWith('.sql')).sort()) {
    await db.query(readFileSync(join(MIGRATIONS, f), 'utf8'));
  }
  for (const n of ['alice', 'bob', 'chloe', 'dan', 'eve']) U[n] = await newUser(n);
  await befriend(U.alice, U.bob); // alice <-> bob amis ; chloe = inconnue
});
after(async () => { await db?.end(); });

// ---------------------------------------------------------------------
test('inscription : un profil est créé automatiquement', async () => {
  const r = await rows(U.alice, `select username, display_name from public.profiles where id=$1`, [U.alice]);
  assert.deepEqual(r, [{ username: 'alice', display_name: 'alice' }]);
});

test('identifiant déjà pris : un suffixe est ajouté', async () => {
  const id = await newUser('alice2', { username: 'alice' });
  const r = await rows(id, `select username from public.profiles where id=$1`, [id]);
  assert.equal(r[0].username, 'alice1');
});

test('voyage public visible, voyage privé refusé à un inconnu', async () => {
  const pub = await newTrip(U.alice, 'public');
  const priv = await newTrip(U.alice, 'private');
  assert.equal(await count(U.chloe, `select 1 from public.trips where id=$1`, [pub]), 1);
  assert.equal(await count(U.chloe, `select 1 from public.trips where id=$1`, [priv]), 0);
  assert.equal(await count(U.chloe, `select 1 from public.trip_stops where trip_id=$1`, [priv]), 0);
  assert.equal(await count(U.bob, `select 1 from public.trips where id=$1`, [priv]), 0, 'même un ami ne voit pas le privé');
});

test('voyage « amis » : visible par un ami, refusé à un inconnu', async () => {
  const t = await newTrip(U.alice, 'friends');
  assert.equal(await count(U.bob, `select 1 from public.trips where id=$1`, [t]), 1);
  assert.equal(await count(U.chloe, `select 1 from public.trips where id=$1`, [t]), 0);
});

test('visiteur non connecté : aucun voyage, même public', async () => {
  await newTrip(U.alice, 'public');
  await assert.rejects(as(null, `select * from public.trips`));
});

test('profil privé : voyage public réservé aux amis et abonnés acceptés', async () => {
  const p = await newUser('priv');
  await as(p, `update public.profiles set is_private = true where id=$1`, [p]);
  const t = await newTrip(p, 'public');
  assert.equal(await count(U.chloe, `select 1 from public.trips where id=$1`, [t]), 0);

  // l'abonnement est forcé « en attente », même si le client tente 'accepted'
  await as(U.chloe, `insert into public.follows (follower_id, followee_id, status) values ($1,$2,'accepted')`, [U.chloe, p]);
  const st = await rows(U.chloe, `select status from public.follows where follower_id=$1 and followee_id=$2`, [U.chloe, p]);
  assert.equal(st[0].status, 'pending');
  assert.equal(await count(U.chloe, `select 1 from public.trips where id=$1`, [t]), 0);

  // la personne suivie ne peut pas réattribuer l'abonnement à quelqu'un d'autre
  await assert.rejects(as(p, `update public.follows set follower_id=$1 where follower_id=$2 and followee_id=$3`, [U.dan, U.chloe, p]));

  await as(p, `update public.follows set status='accepted' where follower_id=$1 and followee_id=$2`, [U.chloe, p]);
  assert.equal(await count(U.chloe, `select 1 from public.trips where id=$1`, [t]), 1);
});

test('demande d’ami : impossible de s’auto-accepter', async () => {
  await as(U.dan, `insert into public.friendships (requester_id, addressee_id, status) values ($1,$2,'accepted')`, [U.dan, U.eve]);
  let r = await rows(U.dan, `select status from public.friendships where requester_id=$1`, [U.dan]);
  assert.equal(r[0].status, 'pending');
  assert.equal(await count(U.dan, `update public.friendships set status='accepted' where requester_id=$1`, [U.dan]), 0);
  r = await rows(U.dan, `select status from public.friendships where requester_id=$1`, [U.dan]);
  assert.equal(r[0].status, 'pending');
});

test('blocage : masque tout et supprime l’amitié', async () => {
  const x = await newUser('blocker'); const y = await newUser('blocked');
  await befriend(x, y);
  const t = await newTrip(x, 'public');
  assert.equal(await count(y, `select 1 from public.trips where id=$1`, [t]), 1);
  await as(x, `insert into public.blocks (blocker_id, blocked_id) values ($1,$2)`, [x, y]);
  assert.equal(await count(y, `select 1 from public.trips where id=$1`, [t]), 0);
  assert.equal(await count(y, `select 1 from public.profiles where id=$1`, [x]), 0);
  assert.equal(await count(x, `select 1 from public.friendships where $1 in (requester_id, addressee_id)`, [y]), 0);
  await assert.rejects(as(y, `insert into public.friendships (requester_id, addressee_id) values ($1,$2)`, [y, x]));
});

test('on ne modifie que ses propres données', async () => {
  const t = await newTrip(U.alice, 'public');
  assert.equal(await count(U.chloe, `update public.trips set title='piraté' where id=$1`, [t]), 0);
  assert.equal(await count(U.chloe, `delete from public.trips where id=$1`, [t]), 0);
  assert.equal(await count(U.chloe, `update public.profiles set display_name='piraté' where id=$1`, [U.alice]), 0);
  await assert.rejects(as(U.chloe, `insert into public.trips (owner_id, title) values ($1,'faux')`, [U.alice]));
  await assert.rejects(as(U.chloe, `insert into public.trip_days (trip_id, day_index) values ($1, 1)`, [t]));
  const r = await rows(U.alice, `select title from public.trips where id=$1`, [t]);
  assert.equal(r[0].title, 'Voyage public');
});

test('enregistrer : impossible d’enregistrer un voyage inaccessible', async () => {
  const priv = await newTrip(U.alice, 'private');
  await assert.rejects(as(U.chloe, `insert into public.saved_trips (user_id, trip_id) values ($1,$2)`, [U.chloe, priv]));
});

test('voyage enregistré puis rendu privé : il disparaît de la bibliothèque', async () => {
  const t = await newTrip(U.alice, 'public', ['JP']);
  await as(U.dan, `insert into public.saved_trips (user_id, trip_id) values ($1,$2)`, [U.dan, t]);
  const q = `select t.id from public.saved_trips s join public.trips t on t.id=s.trip_id where s.user_id=$1`;
  assert.equal(await count(U.dan, q, [U.dan]), 1);
  await as(U.alice, `update public.trips set visibility='private' where id=$1`, [t]);
  assert.equal(await count(U.dan, q, [U.dan]), 0);
  const c = await rows(U.dan, `select * from public.my_saved_trips_by_continent()`);
  assert.equal(c.length, 0);
});

test('classement par continent : un voyage multi-continents compte dans chacun', async () => {
  const u = await newUser('collector');
  const rome = await newTrip(U.alice, 'public', ['IT']);
  const tokyo = await newTrip(U.alice, 'public', ['JP']);
  const tour = await newTrip(U.alice, 'public', ['FR', 'US', 'ID']); // Paris → New York → Bali
  const mkech = await newTrip(U.alice, 'public', ['MA']);
  for (const t of [rome, tokyo, tour, mkech]) {
    await as(u, `insert into public.saved_trips (user_id, trip_id) values ($1,$2)`, [u, t]);
  }
  const r = await rows(u, `select continent, trip_count::int as n from public.my_saved_trips_by_continent()`);
  const m = Object.fromEntries(r.map((x) => [x.continent, x.n]));
  assert.deepEqual(m, { europe: 2, asia: 2, north_america: 1, africa: 1 });
  const saved = await rows(u, `select count(*)::int n from public.saved_trips where user_id=$1`, [u]);
  assert.equal(saved[0].n, 4, 'aucune duplication');
});

test('tableau public : ne rend jamais public un voyage privé ou « amis »', async () => {
  const pub = await newTrip(U.alice, 'public');
  const fr = await newTrip(U.alice, 'friends');
  const b = (await as(U.bob, `insert into public.boards (owner_id, name, visibility) values ($1,'Été 2027','public') returning id`, [U.bob])).rows[0].id;
  await as(U.bob, `insert into public.board_items (board_id, trip_id) values ($1,$2),($1,$3)`, [b, pub, fr]);
  assert.equal(await count(U.bob, `select 1 from public.board_items where board_id=$1`, [b]), 2);
  assert.equal(await count(U.chloe, `select 1 from public.boards where id=$1`, [b]), 1);
  const seen = await rows(U.chloe, `select trip_id from public.board_items where board_id=$1`, [b]);
  assert.deepEqual(seen.map((x) => x.trip_id), [pub]);
  // si alice repasse en privé, bob lui-même ne le voit plus dans son tableau
  await as(U.alice, `update public.trips set visibility='private' where id=$1`, [fr]);
  assert.equal(await count(U.bob, `select 1 from public.board_items where board_id=$1`, [b]), 1);
});

test('tableaux privés par défaut', async () => {
  const b = (await as(U.bob, `insert into public.boards (owner_id, name) values ($1,'Secret') returning id, visibility`, [U.bob])).rows[0];
  assert.equal(b.visibility, 'private');
  assert.equal(await count(U.alice, `select 1 from public.boards where id=$1`, [b.id]), 0);
});

test('recommandation d’ami : visible tant que la source l’est, badge retiré sinon', async () => {
  const src = await newTrip(U.alice, 'friends');
  const place = (await as(U.alice, `insert into public.places (provider, name, created_by) values ('user','Brunch Sarah',$1) returning id`, [U.alice])).rows[0].id;
  const rec = (await as(U.alice, `insert into public.recommendations (author_id, place_id, source_trip_id, visibility) values ($1,$2,$3,'friends') returning id`, [U.alice, place, src])).rows[0].id;

  assert.equal(await count(U.bob, `select 1 from public.recommendations where id=$1`, [rec]), 1);
  assert.equal(await count(U.chloe, `select 1 from public.recommendations where id=$1`, [rec]), 0);

  // bob l'ajoute à son voyage
  const mine = await newTrip(U.bob, 'private');
  const day = (await as(U.bob, `insert into public.trip_days (trip_id, day_index) values ($1,1) returning id`, [mine])).rows[0].id;
  await as(U.bob, `insert into public.activities (trip_id, day_id, place_id, slot, title, origin, recommendation_id) values ($1,$2,$3,'lunch','Brunch','friend',$4)`, [mine, day, place, rec]);

  const badge = `select p.display_name from public.activities a
                 left join public.recommendations r on r.id = a.recommendation_id
                 left join public.profiles p on p.id = r.author_id where a.trip_id=$1`;
  assert.equal((await rows(U.bob, badge, [mine]))[0].display_name, 'alice');

  // alice rend son voyage privé → le lieu reste chez bob, le nom d'alice disparaît
  await as(U.alice, `update public.trips set visibility='private' where id=$1`, [src]);
  const after = await rows(U.bob, badge, [mine]);
  assert.equal(after.length, 1);
  assert.equal(after[0].display_name, null);
});

test('impossible d’attribuer une recommandation qu’on ne peut pas voir', async () => {
  const place = (await as(U.alice, `insert into public.places (provider, name, created_by) values ('user','Rooftop',$1) returning id`, [U.alice])).rows[0].id;
  const rec = (await as(U.alice, `insert into public.recommendations (author_id, place_id, visibility) values ($1,$2,'private') returning id`, [U.alice, place])).rows[0].id;
  const t = await newTrip(U.chloe, 'private');
  const day = (await as(U.chloe, `insert into public.trip_days (trip_id, day_index) values ($1,1) returning id`, [t])).rows[0].id;
  await assert.rejects(as(U.chloe, `insert into public.activities (trip_id, day_id, slot, title, origin, recommendation_id) values ($1,$2,'dinner','x','friend',$3)`, [t, day, rec]));
});

test('activité : la journée doit appartenir au même voyage', async () => {
  const t1 = await newTrip(U.alice, 'private'); const t2 = await newTrip(U.alice, 'private');
  const d2 = (await as(U.alice, `insert into public.trip_days (trip_id, day_index) values ($1,1) returning id`, [t2])).rows[0].id;
  await assert.rejects(as(U.alice, `insert into public.activities (trip_id, day_id, slot, title) values ($1,$2,'morning','x')`, [t1, d2]));
});

test('lieux vérifiés : créés uniquement côté serveur', async () => {
  await assert.rejects(as(U.alice, `insert into public.places (provider, external_id, name, created_by) values ('google','abc','Faux',$1)`, [U.alice]));
  await assert.rejects(as(U.alice, `insert into public.places (provider, name, created_by, verified_at) values ('user','Faux',$1, now())`, [U.alice]));
});

test('publications : « amis » invisibles pour un inconnu, likes contrôlés', async () => {
  const p = (await as(U.alice, `insert into public.posts (author_id, body, visibility) values ($1,'Super Rome','friends') returning id`, [U.alice])).rows[0].id;
  assert.equal(await count(U.bob, `select 1 from public.posts where id=$1`, [p]), 1);
  assert.equal(await count(U.chloe, `select 1 from public.posts where id=$1`, [p]), 0);
  await assert.rejects(as(U.chloe, `insert into public.likes (user_id, post_id) values ($1,$2)`, [U.chloe, p]));
  await as(U.bob, `insert into public.likes (user_id, post_id) values ($1,$2)`, [U.bob, p]);
  await assert.rejects(as(U.alice, `insert into public.posts (author_id, body, is_sponsored) values ($1,'pub',true)`, [U.alice]));
});

test('couverture personnelle jamais écrasée par une mise à jour automatique', async () => {
  const t = await newTrip(U.alice, 'private');
  await as(U.alice, `update public.trips set cover_path='perso.jpg', cover_source='user' where id=$1`, [t]);
  await as(U.alice, `update public.trips set cover_path='auto.jpg', cover_source='auto' where id=$1`, [t]);
  const r = await rows(U.alice, `select cover_path, cover_source from public.trips where id=$1`, [t]);
  assert.deepEqual(r[0], { cover_path: 'perso.jpg', cover_source: 'user' });
});

test('photo de profil : chacun n’écrit que dans son propre dossier', async () => {
  await as(U.alice, `insert into storage.objects (bucket_id, name) values ('avatars', $1)`, [`${U.alice}/a.jpg`]);
  await assert.rejects(as(U.chloe, `insert into storage.objects (bucket_id, name) values ('avatars', $1)`, [`${U.alice}/hack.jpg`]));
  assert.equal(await count(U.chloe, `delete from storage.objects where name=$1`, [`${U.alice}/a.jpg`]), 0);
});

test('photos de publication : lisibles selon la visibilité de la publication', async () => {
  const p = (await as(U.alice, `insert into public.posts (author_id, body, visibility) values ($1,'Photos','friends') returning id`, [U.alice])).rows[0].id;
  await as(U.alice, `insert into storage.objects (bucket_id, name) values ('post-photos', $1)`, [`${p}/1.jpg`]);
  assert.equal(await count(U.bob, `select 1 from storage.objects where name=$1`, [`${p}/1.jpg`]), 1);
  assert.equal(await count(U.chloe, `select 1 from storage.objects where name=$1`, [`${p}/1.jpg`]), 0);
});

test('IA : conversation réservée au propriétaire du voyage', async () => {
  const t = await newTrip(U.alice, 'public');
  await assert.rejects(as(U.bob, `insert into public.ai_conversations (trip_id, user_id) values ($1,$2)`, [t, U.bob]));
  await as(U.alice, `insert into public.ai_conversations (trip_id, user_id) values ($1,$2)`, [t, U.alice]);
  assert.equal(await count(U.bob, `select 1 from public.ai_conversations where trip_id=$1`, [t]), 0);
});

test('suppression du compte : toutes les données suivent', async () => {
  const z = await newUser('leaver');
  const t = await newTrip(z, 'public');
  await as(z, `insert into public.posts (author_id, body, visibility) values ($1,'bye','public')`, [z]);
  await admin(`delete from auth.users where id=$1`, [z]);
  const r = await admin(`select (select count(*) from public.trips where owner_id=$1)::int t,
                                (select count(*) from public.posts where author_id=$1)::int p,
                                (select count(*) from public.profiles where id=$1)::int pr`, [z]);
  assert.deepEqual(r.rows[0], { t: 0, p: 0, pr: 0 });
  assert.equal(await count(U.alice, `select 1 from public.trips where id=$1`, [t]), 0);
});

test('identifiant disponible : accessible sans compte, ne révèle rien d’autre', async () => {
  const r1 = await rows(null, `select public.username_available('alice') ok`);
  const r2 = await rows(null, `select public.username_available('nouveau_nom') ok`);
  const r3 = await rows(null, `select public.username_available('A B') ok`);
  assert.deepEqual([r1[0].ok, r2[0].ok, r3[0].ok], [false, true, false]);
});

test('recherche d’amis : trouve par nom, exclut les profils bloqués', async () => {
  const s = await newUser('sarah_rome'); const k = await newUser('kevin');
  let r = await rows(k, `select username from public.search_profiles('sarah')`);
  assert.deepEqual(r.map((x) => x.username), ['sarah_rome']);
  await as(s, `insert into public.blocks (blocker_id, blocked_id) values ($1,$2)`, [s, k]);
  r = await rows(k, `select username from public.search_profiles('sarah')`);
  assert.equal(r.length, 0);
});

test('relation : statut ami / abonné exact', async () => {
  const r = await rows(U.alice, `select public.relationship_with($1) rel`, [U.bob]);
  assert.equal(r[0].rel.friend, 'accepted');
  const r2 = await rows(U.alice, `select public.relationship_with($1) rel`, [U.eve]);
  assert.deepEqual(r2[0].rel, { friend: 'none', friend_incoming: false, following: 'none', blocked: false });
});

test('fonctions de vérification : impossible d’espionner les relations des autres', async () => {
  // alice et bob sont amis ; chloe ne doit pas pouvoir le découvrir
  const spy = await rows(U.chloe, `select public.are_friends($1,$2) f, public.is_blocked($1,$2) b,
                                          public.can_see_owner_content($1,$2,'friends') c`, [U.alice, U.bob]);
  assert.deepEqual(spy[0], { f: false, b: false, c: false });
  const own = await rows(U.alice, `select public.are_friends($1,$2) f`, [U.alice, U.bob]);
  assert.equal(own[0].f, true);
  const priv = await newTrip(U.alice, 'private');
  const o = await rows(U.chloe, `select public.is_trip_owner($1,$2) x`, [U.alice, priv]);
  assert.equal(o[0].x, false);
  await assert.rejects(as(null, `select public.are_friends($1,$2)`, [U.alice, U.bob]));
});

test('créateur certifié : impossible de se certifier soi-même', async () => {
  await assert.rejects(as(U.dan, `update public.profiles set is_creator = true where id=$1`, [U.dan]));
  await admin(`update public.profiles set is_creator = true, creator_verified_at = now() where id=$1`, [U.eve]);
  const r = await rows(U.dan, `select is_creator from public.profiles where id=$1`, [U.eve]);
  assert.equal(r[0].is_creator, true);
  // la certification n'empêche pas l'utilisateur de modifier le reste de son profil
  await as(U.eve, `update public.profiles set bio='Créatrice' where id=$1`, [U.eve]);
});

test('compteurs de profil : amis, abonnés, carnets visibles seulement', async () => {
  const c = await newUser('counted');
  await befriend(c, U.bob);
  await as(U.chloe, `insert into public.follows (follower_id, followee_id) values ($1,$2)`, [U.chloe, c]);
  await newTrip(c, 'public'); await newTrip(c, 'private'); await newTrip(c, 'friends');
  const asChloe = (await rows(U.chloe, `select public.profile_counts($1) c`, [c]))[0].c;
  assert.deepEqual(asChloe, { friends: 1, followers: 1, following: 0, trips: 1 });
  const asBob = (await rows(U.bob, `select public.profile_counts($1) c`, [c]))[0].c;
  assert.equal(asBob.trips, 2);
});

test('suggestions : amis de mes amis, sans les amis actuels ni les bloqués', async () => {
  const a = await newUser('sugg_a'); const b = await newUser('sugg_b');
  const x = await newUser('sugg_x'); const y = await newUser('sugg_y');
  await befriend(a, b); await befriend(b, x); await befriend(b, y);
  let r = await rows(a, `select username, mutual_count::int m from public.suggest_friends(10) order by username`);
  assert.deepEqual(r, [{ username: 'sugg_x', m: 1 }, { username: 'sugg_y', m: 1 }]);
  await as(y, `insert into public.blocks (blocker_id, blocked_id) values ($1,$2)`, [y, a]);
  r = await rows(a, `select username from public.suggest_friends(10)`);
  assert.deepEqual(r.map((z) => z.username), ['sugg_x']);
});

test('tableaux : on peut y ranger des adresses, toujours avec contrôle d’accès', async () => {
  const place = (await as(U.alice, `insert into public.places (provider, name, created_by) values ('user','Da Enzo',$1) returning id`, [U.alice])).rows[0].id;
  const b = (await as(U.alice, `insert into public.boards (owner_id, name) values ($1,'Rome') returning id`, [U.alice])).rows[0].id;
  await as(U.alice, `insert into public.board_place_items (board_id, place_id) values ($1,$2)`, [b, place]);
  assert.equal(await count(U.chloe, `select 1 from public.board_place_items where board_id=$1`, [b]), 0, 'tableau privé');
  await assert.rejects(as(U.chloe, `insert into public.board_place_items (board_id, place_id) values ($1,$2)`, [b, place]));
  const t = (await as(U.alice, `insert into public.trips (owner_id, title, kind) values ($1,'Souvenirs','past') returning kind`, [U.alice])).rows[0];
  assert.equal(t.kind, 'past');
});
