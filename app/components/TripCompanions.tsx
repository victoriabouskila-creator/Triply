import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Avatar, Button, Card, ErrorText, Field } from '@/components/ui';
import {
  addCompanions, type Companion, declineCompanion, listCompanions, type Mate, removeCompanion, reprendreVoyage, travelVersions,
} from '@/lib/companions';
import { MASCOT } from '@/lib/mascot';
import { myFriends } from '@/lib/social';
import { supabase } from '@/lib/supabase';
import { colors, fieldShadow, fonts, radius, space, type } from '@/lib/theme';

/** « Partis ensemble » : avec qui, l'invitation à reprendre le voyage, et les autres versions. */
export function TripCompanions({ trip, me, isOwner, ownerName, onVersions }: {
  trip: { id: string; source_trip_id?: string | null }; me: string; isOwner: boolean; ownerName: string;
  onVersions?: (v: { tripId: string; who: Mate; original: boolean }[]) => void;
}) {
  const router = useRouter();
  const [list, setList] = useState<Companion[]>([]);
  const [versions, setVersions] = useState<{ tripId: string; who: Mate; original: boolean }[]>([]);
  const [picker, setPicker] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [c, v] = await Promise.all([
      trip.source_trip_id ? Promise.resolve([] as Companion[]) : listCompanions(trip.id),
      travelVersions(trip),
    ]);
    setList(c); setVersions(v); onVersions?.(v);
  }, [trip.id, trip.source_trip_id]);
  useEffect(() => { load().catch(() => null); }, [load]);

  const mine = list.find((c) => c.user.id === me);
  const people = list.filter((c) => c.user.id !== me);
  if (!isOwner && !mine && !versions.length && !people.length) return null;

  async function reprendre() {
    setBusy(true); setError(null);
    try { const copy = await reprendreVoyage(trip.id); router.push({ pathname: '/trip/[id]', params: { id: copy, repris: '1' } }); }
    catch (e) { setError(e instanceof Error ? e.message : 'Erreur'); }
    finally { setBusy(false); }
  }

  return (
    <>
      {mine && mine.status === 'invite' ? (
        <Card style={{ backgroundColor: '#FFF1D6' }}>
          <View style={{ flexDirection: 'row', gap: space.md, alignItems: 'center' }}>
            <Image source={MASCOT.salut} style={{ width: 72, height: 72 }} contentFit="contain" />
            <View style={{ flex: 1 }}>
              <Text style={type.strong}>Vous étiez de ce voyage !</Text>
              <Text style={[type.small, { marginTop: 2 }]}>{ownerName} vous a ajouté comme compagnon. Reprenez le voyage pour donner votre propre avis sur chaque adresse.</Text>
            </View>
          </View>
          <Button label="Reprendre ce voyage avec mes avis" icon="copy-outline" onPress={reprendre} loading={busy} style={{ marginTop: space.md }} />
          <Button label="Je n’y étais pas" variant="ghost" small disabled={busy} onPress={async () => {
            try { await declineCompanion(trip.id, me); await load(); } catch (e) { setError(e instanceof Error ? e.message : 'Erreur'); }
          }} />
          <ErrorText>{error}</ErrorText>
        </Card>
      ) : null}

      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={type.label}>{trip.source_trip_id ? 'Ce voyage, vu par les autres' : 'Partis ensemble'}</Text>
          {isOwner && !trip.source_trip_id ? (
            <Pressable onPress={() => setPicker(true)} accessibilityRole="button" hitSlop={10}>
              <Text style={{ color: colors.primary, fontFamily: fonts.semibold }}>+ Ajouter</Text>
            </Pressable>
          ) : null}
        </View>

        {!trip.source_trip_id ? (
          people.length || mine ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: space.sm }}>
              {list.map((c) => (
                <Pressable key={c.user.id} onPress={() => router.push(`/user/${c.user.id}`)} style={{ alignItems: 'center', width: 64 }} accessibilityRole="link">
                  <Avatar path={c.user.avatar_path} name={c.user.display_name} size={48} />
                  <Text numberOfLines={1} style={{ fontSize: 12, fontFamily: fonts.medium, color: colors.ink, marginTop: 4 }}>{c.user.id === me ? 'Moi' : c.user.display_name.split(' ')[0]}</Text>
                  <Text style={{ fontSize: 11, color: colors.muted }}>{c.status === 'accepte' ? 'a son avis' : 'invité'}</Text>
                  {isOwner ? (
                    <Pressable onPress={async () => { try { await removeCompanion(trip.id, c.user.id); await load(); } catch { /* rien */ } }} hitSlop={6}
                      accessibilityLabel={`Retirer ${c.user.display_name}`} style={{ position: 'absolute', top: -4, right: 2, width: 20, height: 20, borderRadius: 10, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center', ...fieldShadow }}>
                      <Text style={{ fontSize: 12, color: colors.muted }}>✕</Text>
                    </Pressable>
                  ) : null}
                </Pressable>
              ))}
            </View>
          ) : (
            <Text style={[type.small, { marginTop: 4 }]}>
              {isOwner ? 'Vous n’étiez pas seul ? Ajoutez vos compagnons : chacun pourra reprendre ce voyage et donner son propre avis.' : ''}
            </Text>
          )
        ) : null}

        {versions.length ? (
          <View style={{ marginTop: space.md, gap: 8 }}>
            <Text style={type.small}>{trip.source_trip_id ? 'Les autres versions de ce voyage :' : 'Leurs versions, avec leurs avis :'}</Text>
            {versions.map((v) => (
              <Pressable key={v.tripId} onPress={() => router.push(`/trip/${v.tripId}`)} accessibilityRole="link"
                style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.bg, borderRadius: radius.md, padding: 10 }}>
                <Avatar path={v.who.avatar_path} name={v.who.display_name} size={32} />
                <Text style={[type.body, { flex: 1 }]}>{v.original ? `Version originale de ${v.who.display_name}` : `Version de ${v.who.display_name}`}</Text>
                <Text style={{ color: colors.primary, fontFamily: fonts.semibold }}>Voir</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
        {mine?.status === 'accepte' && mine.copy_trip_id ? (
          <Button label="Ma version de ce voyage" variant="outline" small onPress={() => router.push(`/trip/${mine.copy_trip_id}`)} style={{ marginTop: space.sm, alignSelf: 'flex-start' }} />
        ) : null}
      </Card>

      {picker ? (
        <MatePicker tripId={trip.id} me={me} already={list.map((c) => c.user.id)} onClose={async (changed) => { setPicker(false); if (changed) await load(); }} />
      ) : null}
    </>
  );
}

function MatePicker({ tripId, me, already, onClose }: { tripId: string; me: string; already: string[]; onClose: (changed: boolean) => void }) {
  const insets = useSafeAreaInsets();
  const [friends, setFriends] = useState<Mate[]>([]);
  const [found, setFound] = useState<Mate[]>([]);
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { myFriends(me).then((f) => setFriends(f as Mate[])).catch(() => null); }, [me]);
  useEffect(() => {
    const term = q.trim().replace(/^@/, '');
    if (term.length < 2) { setFound([]); return; }
    const t = setTimeout(async () => {
      const { data } = await supabase.from('profiles').select('id, username, display_name, avatar_path')
        .or(`username.ilike.%${term.replace(/[%,()]/g, '')}%,display_name.ilike.%${term.replace(/[%,()]/g, '')}%`).neq('id', me).limit(12);
      setFound((data as Mate[]) ?? []);
    }, 300);
    return () => clearTimeout(t);
  }, [q, me]);

  const shown = (q.trim().length >= 2 ? found : friends).filter((p) => !already.includes(p.id));
  const toggle = (id: string) => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  return (
    <Modal visible transparent animationType="slide" onRequestClose={() => onClose(false)}>
      <View style={{ flex: 1, backgroundColor: 'rgba(20,33,61,0.4)', justifyContent: 'flex-end', alignItems: 'center' }}>
        <View style={{ width: '100%', maxWidth: 480, maxHeight: '85%', backgroundColor: colors.bg, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: space.xl, paddingBottom: insets.bottom + space.lg }}>
          <Text style={[type.h2, { marginBottom: space.xs }]}>Avec qui êtes-vous parti ?</Text>
          <Text style={[type.small, { marginBottom: space.md }]}>Ils verront ce voyage et pourront le reprendre avec leurs propres avis.</Text>
          <Field label="Chercher un ami" value={q} onChangeText={setQ} placeholder="Nom ou @identifiant" autoCapitalize="none" />
          <ScrollView style={{ flexGrow: 0 }}>
            {shown.length ? shown.map((p) => {
              const on = sel.has(p.id);
              return (
                <Pressable key={p.id} onPress={() => toggle(p.id)} accessibilityRole="checkbox" accessibilityState={{ checked: on }}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 }}>
                  <Avatar path={p.avatar_path} name={p.display_name} size={40} />
                  <View style={{ flex: 1 }}>
                    <Text style={type.strong}>{p.display_name}</Text>
                    {p.username ? <Text style={type.small}>@{p.username}</Text> : null}
                  </View>
                  <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: on ? colors.primary : colors.card, alignItems: 'center', justifyContent: 'center', ...fieldShadow }}>
                    {on ? <Text style={{ color: '#fff', fontFamily: fonts.bold }}>✓</Text> : null}
                  </View>
                </Pressable>
              );
            }) : (
              <Text style={[type.small, { paddingVertical: space.md }]}>
                {q.trim().length >= 2 ? 'Personne trouvé avec ce nom.' : 'Vos amis FriendTrip apparaissent ici. Vous pouvez aussi chercher par nom.'}
              </Text>
            )}
          </ScrollView>
          <ErrorText>{error}</ErrorText>
          <Button label={sel.size ? `Ajouter (${sel.size})` : 'Ajouter'} disabled={!sel.size} loading={busy} style={{ marginTop: space.md }} onPress={async () => {
            setBusy(true); setError(null);
            try { await addCompanions(tripId, me, [...sel]); onClose(true); }
            catch (e) { setError(e instanceof Error ? e.message : 'Erreur'); setBusy(false); }
          }} />
          <Button label="Annuler" variant="ghost" onPress={() => onClose(false)} />
        </View>
      </View>
    </Modal>
  );
}
