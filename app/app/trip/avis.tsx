import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { BackHeader } from '@/components/Header';
import { Button, Card, Chip, ErrorText, Field, Screen, Stars } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { FUTURE_TRIPS } from '@/lib/features';
import { supabase } from '@/lib/supabase';
import { colors, fonts, HIT, space, type } from '@/lib/theme';

// Après le voyage : note du voyage, avis sur les activités faites, hébergements, puis photos et récit.
// Les lieux notés peuvent être recommandés aux amis : ils nourrissent « Les adresses de mes amis » et l'IA.

interface Stop { id: string; label: string; country_code: string | null; position: number }
interface TripRow {
  id: string; owner_id: string; title: string; rating: number | null; review: string | null; reviewed_at: string | null;
  pros: string | null; cons: string | null;
  trip_stops: Stop[];
}
interface Day { id: string; day_index: number; title: string | null; stop_id: string | null }
interface Act {
  id: string; day_id: string; slot: string; position: number; title: string; place_id: string | null; place_hint: string | null;
  done: boolean | null; rating: number | null; review: string | null;
  places: { name: string; address: string | null } | null;
}
interface Reco { id: string; place_id: string; comment: string | null; rating: number | null; place: { name: string; address: string | null; category: string | null; country_code: string | null } | null }
interface Hotel { recoId: string | null; name: string; stopId: string | null; rating: number | null; comment: string; recommend: boolean }

const SLOT_ORDER = ['morning', 'lunch', 'afternoon', 'dinner', 'evening'];
const one = <T,>(v: T | T[] | null): T | null => (Array.isArray(v) ? v[0] ?? null : v);

export default function TripReview() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { session } = useAuth();
  const me = session?.user.id;

  const [trip, setTrip] = useState<TripRow | null>(null);
  const [days, setDays] = useState<Day[]>([]);
  const [acts, setActs] = useState<Act[]>([]);
  const [recos, setRecos] = useState<Reco[]>([]);
  const [state, setState] = useState<'loading' | 'ok' | 'error'>('loading');
  const [rating, setRating] = useState<number | null>(null);
  const [review, setReview] = useState('');
  const [pros, setPros] = useState('');
  const [cons, setCons] = useState('');
  // Avis par activité : fait ou non, note, commentaire, recommandation aux amis.
  const [edits, setEdits] = useState<Record<string, { done: boolean | null; rating: number | null; review: string; recommend: boolean }>>({});
  const [hotels, setHotels] = useState<Hotel[]>([]);
  const [removedRecos, setRemovedRecos] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    (async () => {
      const [{ data: t }, { data: d }, { data: a }, { data: r }] = await Promise.all([
        supabase.from('trips').select('id, owner_id, title, rating, review, reviewed_at, pros, cons, trip_stops(id, label, country_code, position)').eq('id', id).maybeSingle(),
        supabase.from('trip_days').select('id, day_index, title, stop_id').eq('trip_id', id).order('day_index'),
        supabase.from('activities').select('id, day_id, slot, position, title, place_id, place_hint, done, rating, review, places(name, address)').eq('trip_id', id),
        supabase.from('recommendations').select('id, place_id, comment, rating, place:places(name, address, category, country_code)').eq('source_trip_id', id),
      ]);
      if (!t) { setState('error'); return; }
      const tr = t as unknown as TripRow;
      const al = ((a ?? []) as unknown as Act[]).map((x) => ({ ...x, places: one(x.places as Act['places']) }));
      const rl = ((r ?? []) as unknown as Reco[]).map((x) => ({ ...x, place: one(x.place as Reco['place']) }));
      setTrip(tr); setDays((d ?? []) as Day[]); setActs(al); setRecos(rl);
      setRating(tr.rating); setReview(tr.review ?? ''); setPros(tr.pros ?? ''); setCons(tr.cons ?? '');
      const recoPlaces = new Set(rl.map((x) => x.place_id));
      setEdits(Object.fromEntries(al.map((x) => [x.id, {
        done: x.done, rating: x.rating, review: x.review ?? '', recommend: !!x.place_id && recoPlaces.has(x.place_id),
      }])));
      const stops = (tr.trip_stops ?? []).slice().sort((p, q) => p.position - q.position);
      setHotels(rl.filter((x) => x.place?.category === 'hotel').map((x) => ({
        recoId: x.id, name: x.place?.name ?? '', rating: x.rating, comment: x.comment ?? '', recommend: true,
        stopId: stops.find((s) => s.country_code === x.place?.country_code)?.id ?? stops[0]?.id ?? null,
      })));
      setState('ok');
    })();
  }, [id]);

  if (state === 'loading') return <Screen header={<BackHeader title="Votre avis" fallback={`/trip/${id}`} />}><Text style={type.body}>Chargement…</Text></Screen>;
  if (state === 'error' || !trip || trip.owner_id !== me) {
    return <Screen header={<BackHeader title="Votre avis" fallback="/trips" />}><Text style={type.body}>Ce voyage est introuvable, ou vous n’en êtes pas l’auteur.</Text></Screen>;
  }

  const stops = (trip.trip_stops ?? []).slice().sort((p, q) => p.position - q.position);
  const stopOf = (dayId: string) => stops.find((s) => s.id === days.find((d) => d.id === dayId)?.stop_id) ?? stops[0];
  const setEdit = (aid: string, patch: Partial<(typeof edits)[string]>) => setEdits((m) => ({ ...m, [aid]: { ...m[aid], ...patch } }));
  const setHotel = (i: number, patch: Partial<Hotel>) => setHotels((l) => l.map((h, j) => (j === i ? { ...h, ...patch } : h)));

  // Lieu enregistré en texte (nom et adresse) pour une activité qui n'en a pas encore.
  async function ensurePlace(a: Act): Promise<string | null> {
    if (a.place_id) return a.place_id;
    const [hn, ha] = (a.place_hint && a.place_hint !== '-' ? a.place_hint : '').split(' | ');
    const { data, error: pe } = await supabase.from('places').insert({
      provider: 'user', name: (hn || a.title).trim(), address: ha?.trim() || null,
      country_code: stopOf(a.day_id)?.country_code ?? null, created_by: me,
    }).select('id').single();
    if (pe || !data) return null;
    await supabase.from('activities').update({ place_id: data.id }).eq('id', a.id);
    return data.id as string;
  }

  async function save() {
    if (!me || !trip) return;
    setSaving(true); setError(null);
    try {
      const { error: te } = await supabase.from('trips').update({
        rating, review: review.trim() || null, pros: pros.trim() || null, cons: cons.trim() || null, reviewed_at: new Date().toISOString(),
      }).eq('id', trip.id);
      if (te) throw new Error(te.message);

      for (const a of FUTURE_TRIPS ? acts : []) {
        const e = edits[a.id];
        if (!e) continue;
        if (e.done !== a.done || e.rating !== a.rating || (e.review.trim() || null) !== (a.review ?? null)) {
          const { error: ae } = await supabase.from('activities').update({
            done: e.done, rating: e.done === false ? null : e.rating, review: e.review.trim() || null,
          }).eq('id', a.id);
          if (ae) throw new Error(ae.message);
        }
        const existing = a.place_id ? recos.find((r) => r.place_id === a.place_id) : undefined;
        if (e.recommend && e.done !== false) {
          const placeId = await ensurePlace(a);
          if (!placeId) continue;
          const row = { comment: e.review.trim() || null, rating: e.rating };
          const { error: re } = existing
            ? await supabase.from('recommendations').update(row).eq('id', existing.id)
            : await supabase.from('recommendations').insert({ ...row, author_id: me, place_id: placeId, source_trip_id: trip.id, visibility: 'friends' });
          if (re) throw new Error(re.message);
        } else if (existing) {
          await supabase.from('recommendations').delete().eq('id', existing.id);
        }
      }

      for (const h of FUTURE_TRIPS ? hotels : []) {
        const name = h.name.trim();
        if (!name) continue;
        const stop = stops.find((s) => s.id === h.stopId) ?? stops[0];
        if (h.recoId) {
          if (!h.recommend) { await supabase.from('recommendations').delete().eq('id', h.recoId); continue; }
          const { error: he } = await supabase.from('recommendations').update({ comment: h.comment.trim() || null, rating: h.rating }).eq('id', h.recoId);
          if (he) throw new Error(he.message);
        } else if (h.recommend) {
          const { data: p, error: pe } = await supabase.from('places').insert({
            provider: 'user', name, address: stop?.label ?? null, category: 'hotel', country_code: stop?.country_code ?? null, created_by: me,
          }).select('id').single();
          if (pe || !p) throw new Error(pe?.message ?? 'Hébergement non enregistré.');
          const { error: he } = await supabase.from('recommendations').insert({
            author_id: me, place_id: p.id, source_trip_id: trip.id, comment: h.comment.trim() || null, rating: h.rating, visibility: 'friends',
          });
          if (he) throw new Error(he.message);
        }
      }
      for (const rid of removedRecos) await supabase.from('recommendations').delete().eq('id', rid);
      setSaving(false);
      router.replace(`/trip/${trip.id}?avis=1`);
    } catch (e) {
      setSaving(false);
      setError(e instanceof Error ? e.message : 'L’avis n’a pas pu être enregistré.');
    }
  }

  const byDay = days.map((d) => ({
    d, list: acts.filter((a) => a.day_id === d.id).sort((p, q) => SLOT_ORDER.indexOf(p.slot) - SLOT_ORDER.indexOf(q.slot) || p.position - q.position),
  })).filter((x) => x.list.length);

  return (
    <Screen header={<BackHeader title="Votre avis" subtitle={trip.title} fallback={`/trip/${trip.id}`} />}>
      <Card>
        <Text style={type.h2}>Comment s’est passé ce voyage ?</Text>
        <View style={{ marginTop: space.sm }}><Stars value={rating} onChange={setRating} label="Note du voyage" size={32} /></View>
        {FUTURE_TRIPS ? null : (
          <>
            <Field label="👍 Ce qui était bien" value={pros} onChangeText={setPros} multiline maxLength={1000}
              placeholder="L’itinéraire, les gens, la nourriture, les plages…" />
            <Field label="👎 Moins bien" value={cons} onChangeText={setCons} multiline maxLength={1000}
              placeholder="Trop de route, la météo, un quartier décevant…" />
          </>
        )}
        <Field label={FUTURE_TRIPS ? 'Votre avis (facultatif)' : 'En quelques mots (facultatif)'} value={review} onChangeText={setReview} multiline maxLength={2000}
          placeholder={FUTURE_TRIPS ? 'Ce que vous avez aimé, ce que vous changeriez…' : 'Vos conseils à quelqu’un qui ferait le même voyage…'} />
      </Card>
      {FUTURE_TRIPS ? null : (
        <Text style={[type.small, { marginBottom: space.md }]}>Vos hôtels, restaurants et activités se notent un par un, jour par jour, sur la page du voyage.</Text>
      )}

      {FUTURE_TRIPS && byDay.length ? (
        <Card>
          <Text style={type.h2}>Ce que vous avez fait</Text>
          <Text style={[type.small, { marginTop: 2 }]}>Notez les lieux. Ceux que vous recommandez apparaîtront chez vos amis, avec votre note.</Text>
          {byDay.map(({ d, list }) => (
            <View key={d.id} style={{ marginTop: space.md }}>
              <Text style={type.label}>Jour {d.day_index}{d.title ? ` — ${d.title}` : ''}</Text>
              {list.map((a) => {
                const e = edits[a.id];
                const place = a.places?.name ?? (a.place_hint && a.place_hint !== '-' ? a.place_hint.split(' | ')[0] : null);
                return (
                  <View key={a.id} style={{ paddingVertical: space.sm, borderTopWidth: 1, borderTopColor: colors.line }}>
                    <Text style={[type.body, { fontFamily: fonts.semibold }]}>{a.title}</Text>
                    {place && place !== a.title ? <Text style={type.small}>{place}</Text> : null}
                    <View style={{ flexDirection: 'row', gap: space.sm, marginTop: space.xs }}>
                      <Chip label="Fait" selected={e?.done === true} onPress={() => setEdit(a.id, { done: e?.done === true ? null : true })} />
                      <Chip label="Pas fait" selected={e?.done === false} onPress={() => setEdit(a.id, { done: e?.done === false ? null : false, recommend: false })} />
                    </View>
                    {e?.done ? (
                      <View style={{ marginTop: space.xs }}>
                        <Stars value={e.rating} onChange={(v) => setEdit(a.id, { rating: v, recommend: e.recommend || v >= 4 })} label={`Note de ${a.title}`} size={24} />
                        <Field label="Un mot (facultatif)" value={e.review} onChangeText={(v) => setEdit(a.id, { review: v })} maxLength={1000} placeholder="Ex. : réserver à l’avance, prendre le menu du jour…" />
                        <Check label="Recommander à mes amis" value={e.recommend} onChange={(v) => setEdit(a.id, { recommend: v })} />
                      </View>
                    ) : null}
                  </View>
                );
              })}
            </View>
          ))}
        </Card>
      ) : null}

      {FUTURE_TRIPS ? <Card>
        <Text style={type.h2}>Où avez-vous dormi ?</Text>
        <Text style={[type.small, { marginTop: 2 }]}>Hôtel, location, chambre d’hôtes… Facultatif.</Text>
        {hotels.map((h, i) => (
          <View key={i} style={{ marginTop: space.md, paddingTop: space.sm, borderTopWidth: 1, borderTopColor: colors.line }}>
            <Field label="Nom de l’hébergement" value={h.name} onChangeText={(v) => setHotel(i, { name: v })} editable={!h.recoId} maxLength={120} placeholder="Hotel Artemide" />
            {stops.length > 1 && !h.recoId ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.xs, marginBottom: space.sm }}>
                {stops.map((s) => <Chip key={s.id} label={s.label} selected={h.stopId === s.id} onPress={() => setHotel(i, { stopId: s.id })} />)}
              </View>
            ) : null}
            <Stars value={h.rating} onChange={(v) => setHotel(i, { rating: v })} label={`Note de ${h.name || 'l’hébergement'}`} size={24} />
            <Field label="Votre avis (facultatif)" value={h.comment} onChangeText={(v) => setHotel(i, { comment: v })} maxLength={1000} placeholder="Calme, bien placé, petit-déjeuner copieux…" />
            <Check label="Recommander à mes amis" value={h.recommend} onChange={(v) => setHotel(i, { recommend: v })} />
            <Button label="Retirer" variant="ghost" small onPress={() => {
              if (h.recoId) setRemovedRecos((l) => [...l, h.recoId!]);
              setHotels((l) => l.filter((_, j) => j !== i));
            }} />
          </View>
        ))}
        <Button label="Ajouter un hébergement" icon="bed-outline" variant="secondary" small style={{ marginTop: space.md }}
          onPress={() => setHotels((l) => [...l, { recoId: null, name: '', stopId: stops[0]?.id ?? null, rating: null, comment: '', recommend: true }])} />
      </Card> : null}

      <Card>
        <Text style={type.h2}>Vos photos</Text>
        <Text style={[type.small, { marginTop: 2 }]}>Ajoutez vos photos et racontez le voyage dans un récit, que vous relirez avant de publier.</Text>
        <Button label="Ajouter mes photos et raconter" icon="images-outline" variant="secondary" style={{ marginTop: space.sm }}
          onPress={() => router.push({ pathname: '/post/new', params: { trip: trip.id } })} />
      </Card>

      {error ? <ErrorText>{error}</ErrorText> : null}
      <Button label={saving ? 'Enregistrement…' : 'Enregistrer mon avis'} loading={saving} onPress={save} style={{ marginTop: space.md }} />
    </Screen>
  );
}

function Check({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: value }} onPress={() => onChange(!value)}
      style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: HIT }}>
      <Ionicons name={value ? 'checkbox' : 'square-outline'} size={24} color={value ? colors.lagoonDark : colors.muted} />
      <Text style={type.body}>{label}</Text>
    </Pressable>
  );
}
