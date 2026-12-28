import Ionicons from '@expo/vector-icons/Ionicons';
import { Link, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { addTripToBoard, ensureIdeas, listMyBoards } from '@/lib/boards';
import { Button } from './ui';
import { formatDateRange, t } from '@/lib/i18n';
import { colors, fonts, radius, shadow, space, type } from '@/lib/theme';
import type { Trip } from '@/lib/types';
import { tripPhotosCached, type TripPhoto } from '@/lib/tripPhotos';
import { Shade, sceneFor } from './Scene';
import { TripGallery } from './TripGallery';
import { Avatar, Certified } from './ui';

export function tripScene(trip: Trip) {
  const stops = (trip.trip_stops ?? []).slice().sort((a, b) => a.position - b.position);
  return sceneFor(stops[0]?.label ?? trip.title, stops[0]?.country_code);
}

function TripCardPlain({ trip, showOwner }: { trip: Trip; showOwner?: boolean }) {
  const stops = (trip.trip_stops ?? []).slice().sort((a, b) => a.position - b.position);
  const where = stops.map((s) => s.label).join(' → ') || 'Destination à définir';
  const [photos, setPhotos] = useState<TripPhoto[]>([]);
  useEffect(() => { let alive = true; tripPhotosCached(trip.id).then((p) => { if (alive) setPhotos(p.slice(0, 10)); }); return () => { alive = false; }; }, [trip.id]);
  return (
    <Link href={`/trip/${trip.id}`} asChild>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={`${trip.title}, ${where}`}
        // Style fixe (pas de fonction) : avec <Link asChild>, le web n'applique pas un style calculé.
        style={{ backgroundColor: colors.card, borderRadius: radius.xl, marginBottom: space.lg, overflow: 'hidden', ...shadow }}
      >
        <TripGallery trip={trip} photos={photos} overlay={<>
          {showOwner && trip.owner ? (
            <View style={{ position: 'absolute', top: 12, left: 12, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: 'rgba(20,33,61,.55)', borderRadius: 999, paddingRight: 10, padding: 3 }}>
              <Avatar path={trip.owner.avatar_path} name={trip.owner.display_name} size={26} />
              <Text style={{ color: '#FFFFFF', fontFamily: fonts.semibold, fontSize: 13 }}>@{trip.owner.username}</Text>
              {trip.owner.is_creator ? <Certified size={15} /> : null}
            </View>
          ) : null}
          <Shade>
            <Text style={{ color: '#FFFFFF', fontFamily: fonts.display, fontSize: 22 }} numberOfLines={1}>{trip.title}</Text>
          </Shade>
        </>} />
        <View style={{ paddingHorizontal: space.lg, paddingVertical: space.md }}>
          <Text style={[type.strong, { fontFamily: fonts.semibold }]} numberOfLines={1}>{where}</Text>
          <Text style={type.small}>
            {formatDateRange(trip.start_date, trip.end_date)} · {t.visibility[trip.visibility]}
            {trip.kind === 'past' ? ' · Voyage réalisé' : ''}{trip.status === 'draft' ? ' · Brouillon' : ''}{trip.rating ? ` · ★ ${trip.rating}/5` : ''}
          </Text>
        </View>
      </Pressable>
    </Link>
  );
}

type Comment = { id: string; body: string; author_id: string; author: { username: string | null; display_name: string; avatar_path: string | null } | null };

/** Carte d'un voyage dans le fil : même présentation que les publications (barre du haut, cœur, commentaires, enregistrer). */
function FeedTripCard({ trip }: { trip: Trip }) {
  const router = useRouter();
  const { session } = useAuth();
  const me = session?.user.id;
  const stops = (trip.trip_stops ?? []).slice().sort((a, b) => a.position - b.position);
  const where = stops.map((x) => x.label).join(' → ') || 'Destination à définir';
  const [photos, setPhotos] = useState<TripPhoto[]>([]);
  useEffect(() => { let alive = true; tripPhotosCached(trip.id).then((p) => { if (alive) setPhotos(p.slice(0, 10)); }); return () => { alive = false; }; }, [trip.id]);

  const [liked, setLiked] = useState(false);
  const [likeCount, setLikeCount] = useState(0);
  const [commentCount, setCommentCount] = useState(0);
  const [saved, setSaved] = useState(false);
  const [open, setOpen] = useState(false);
  const [comments, setComments] = useState<Comment[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const { data: likes } = await supabase.from('trip_likes').select('user_id').eq('trip_id', trip.id);
        const ls = likes ?? [];
        setLikeCount(ls.length); setLiked(!!me && ls.some((l) => l.user_id === me));
        const { count } = await supabase.from('trip_comments').select('id', { count: 'exact', head: true }).eq('trip_id', trip.id);
        setCommentCount(count ?? 0);
        if (me) {
          const { data: sv } = await supabase.from('saved_trips').select('trip_id').eq('trip_id', trip.id).eq('user_id', me).maybeSingle();
          setSaved(!!sv);
        }
      } catch { /* pas bloquant */ }
    })();
  }, [trip.id, me]);

  async function loadComments() {
    const { data } = await supabase.from('trip_comments').select('id, body, author_id, author:profiles!trip_comments_author_id_fkey(username, display_name, avatar_path)')
      .eq('trip_id', trip.id).order('created_at').limit(100);
    const list = (data ?? []) as unknown as Comment[];
    setComments(list); setCommentCount(list.length);
  }

  async function toggleLike() {
    if (!me || busy) return;
    const was = liked;
    setErr(null); setLiked(!was); setLikeCount((n) => n + (was ? -1 : 1));
    const { error } = was
      ? await supabase.from('trip_likes').delete().eq('trip_id', trip.id).eq('user_id', me)
      : await supabase.from('trip_likes').insert({ trip_id: trip.id, user_id: me });
    if (error) { setLiked(was); setLikeCount((n) => n + (was ? 1 : -1)); setErr(error.message); }
  }

  async function toggleComments() {
    const next = !open;
    setOpen(next);
    if (next) await loadComments().catch(() => null);
  }

  async function send() {
    const text = draft.trim();
    if (!text || !me || busy) return;
    setBusy(true); setErr(null);
    const { error } = await supabase.from('trip_comments').insert({ trip_id: trip.id, author_id: me, body: text });
    setBusy(false);
    if (error) { setErr(error.message); return; }
    setDraft(''); await loadComments();
  }

  async function removeComment(c: Comment) {
    const { error } = await supabase.from('trip_comments').delete().eq('id', c.id);
    if (error) { setErr(error.message); return; }
    await loadComments();
  }

  async function toggleSave() {
    if (!me) return;
    setErr(null);
    if (saved) {
      const { error } = await supabase.from('saved_trips').delete().eq('trip_id', trip.id).eq('user_id', me);
      if (error) { setErr(error.message); return; }
      const mine = await listMyBoards(me);
      if (mine.length) await supabase.from('board_items').delete().eq('trip_id', trip.id).in('board_id', mine.map((b) => b.id));
      setSaved(false);
    } else {
      const { error } = await supabase.from('saved_trips').insert({ trip_id: trip.id, user_id: me });
      if (error) { setErr(error.message); return; }
      const ideas = await ensureIdeas(me);
      const added = await addTripToBoard(ideas.id, trip.id);
      if (added.error) setErr(added.error);
      setSaved(true);
    }
  }

  const owner = trip.owner;
  return (
    <View style={{ backgroundColor: colors.card, paddingBottom: space.md, borderBottomWidth: 1, borderBottomColor: colors.chip }}>
      {/* Barre du haut : rond de profil et nom */}
      {owner ? (
        <Pressable accessibilityRole="link" accessibilityLabel={`Profil de ${owner.display_name}`} onPress={() => router.push(`/user/${owner.id}`)}
          style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.md, paddingVertical: space.sm }}>
          <Avatar path={owner.avatar_path} name={owner.display_name} size={34} />
          <View style={{ flex: 1 }}>
            <Text style={[type.label, { fontWeight: '700' }]}>@{owner.username ?? 'voyageur'}</Text>
            <Text style={type.small} numberOfLines={1}>{where}</Text>
          </View>
        </Pressable>
      ) : null}

      {/* Photo du voyage : toucher ouvre le voyage */}
      <Link href={`/trip/${trip.id}`} asChild>
        <Pressable accessibilityRole="link" accessibilityLabel={`${trip.title}, ${where}`}>
          <TripGallery trip={trip} photos={photos} overlay={<>
            <Shade>
              <Text style={{ color: '#FFFFFF', fontFamily: fonts.display, fontSize: 22 }} numberOfLines={1}>{trip.title}</Text>
            </Shade>
          </>} />
        </Pressable>
      </Link>

      {/* Ligne d'actions : cœur, commentaire, enregistrer */}
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.sm, marginTop: 2 }}>
        <Pressable accessibilityRole="button" accessibilityLabel={liked ? 'Retirer le j’aime' : 'J’aime ce voyage'} accessibilityState={{ selected: liked, disabled: !me }}
          onPress={toggleLike} disabled={!me} hitSlop={6} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name={liked ? 'heart' : 'heart-outline'} size={26} color={liked ? colors.primary : colors.ink} />
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={open ? 'Masquer les commentaires' : 'Voir les commentaires'} accessibilityState={{ expanded: open }}
          onPress={toggleComments} hitSlop={6} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="chatbubble-outline" size={24} color={colors.ink} />
        </Pressable>
        {me ? (
          <Pressable accessibilityRole="button" accessibilityLabel={saved ? 'Retirer le voyage de mes enregistrés' : 'Enregistrer le voyage'} accessibilityState={{ selected: saved }}
            onPress={toggleSave} hitSlop={6} style={{ marginLeft: 'auto', width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name={saved ? 'bookmark' : 'bookmark-outline'} size={24} color={saved ? colors.primary : colors.ink} />
          </Pressable>
        ) : null}
      </View>

      <View style={{ paddingHorizontal: space.md, gap: 4 }}>
        <Text style={[type.small, { fontWeight: '700' }]}>{likeCount} J’aime</Text>
        <Text style={type.body}>
          <Text style={{ fontWeight: '700' }}>@{owner?.username ?? 'voyageur'} </Text>{trip.title}
        </Text>
        <Text style={type.small}>{formatDateRange(trip.start_date, trip.end_date)} · {t.visibility[trip.visibility]}{trip.kind === 'past' ? ' · Voyage réalisé' : ''}</Text>

        {commentCount > 0 && !open ? (
          <Pressable accessibilityRole="button" onPress={toggleComments} style={{ minHeight: 32, justifyContent: 'center' }}>
            <Text style={[type.small, { color: colors.ink }]}>Voir les {commentCount} commentaire{commentCount > 1 ? 's' : ''}</Text>
          </Pressable>
        ) : null}

        {open ? (
          <View style={{ marginTop: 4, gap: space.sm }}>
            {comments.map((c) => (
              <View key={c.id} style={{ flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' }}>
                <Avatar path={c.author?.avatar_path ?? null} name={c.author?.display_name ?? '?'} size={26} />
                <View style={{ flex: 1 }}>
                  <Text style={type.small}><Text style={{ fontWeight: '700' }}>{c.author?.username ?? c.author?.display_name ?? 'voyageur'}</Text> {c.body}</Text>
                  {c.author_id === me ? (
                    <Pressable accessibilityRole="button" accessibilityLabel="Supprimer mon commentaire" onPress={() => removeComment(c)} style={{ minHeight: 28, justifyContent: 'center' }}>
                      <Text style={[type.small, { color: colors.primary }]}>Supprimer</Text>
                    </Pressable>
                  ) : null}
                </View>
              </View>
            ))}
            {me ? (
              <View style={{ flexDirection: 'row', gap: space.sm, alignItems: 'center' }}>
                <TextInput value={draft} onChangeText={setDraft} placeholder="Ajouter un commentaire…" accessibilityLabel="Votre commentaire" maxLength={2000}
                  style={{ flex: 1, borderRadius: radius.lg, paddingHorizontal: 12, paddingVertical: 10, color: colors.ink, backgroundColor: colors.bg }} />
                <Button label="Publier" small onPress={send} disabled={!draft.trim() || busy} />
              </View>
            ) : null}
          </View>
        ) : null}

        {err ? <Text style={[type.small, { color: colors.primary, marginTop: 4 }]}>{err}</Text> : null}
      </View>
    </View>
  );
}

/** Carte d'un voyage : style du fil dans l'accueil, style habituel ailleurs (Mes voyages…). */
export function TripCard({ trip, showOwner }: { trip: Trip; showOwner?: boolean }) {
  return showOwner ? <FeedTripCard trip={trip} /> : <TripCardPlain trip={trip} showOwner={showOwner} />;
}

export const TRIP_SELECT =
  'id, owner_id, title, summary, start_date, end_date, date_flexibility, preferences, visibility, status, kind, cover_path, cover_source, hide_scene, created_at, rating, reviewed_at, ' +
  'trip_stops(id, trip_id, position, label, country_code, lat, lng, arrive_on, leave_on, transport_to_next, transports_to_next), ' +
  'owner:profiles!trips_owner_id_fkey(id, username, display_name, avatar_path, is_creator, updated_at)';
