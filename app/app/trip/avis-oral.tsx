import AsyncStorage from '@react-native-async-storage/async-storage';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { BackHeader } from '@/components/Header';
import { StoryBox } from '@/components/StoryBox';
import { Button, Card, ErrorText, Field, Screen, Stars } from '@/components/ui';
import { categoryOf, VERDICTS, type Verdict } from '@/lib/addresses';
import { useAuth } from '@/lib/auth';
import { MASCOT, MASCOT_NAME } from '@/lib/mascot';
import { functionError } from '@/lib/narrate';
import { supabase } from '@/lib/supabase';
import { listTripPhotos } from '@/lib/tripPhotos';
import { colors, fonts, radius, space, type } from '@/lib/theme';

// « Donner mon avis à l'oral » : le voyage est déjà construit (par les photos ou le récit). On passe les adresses
// une par une, la personne dit ce qu'elle en a pensé, puis l'IA met ses mots en forme (verdict, + et −, note s'il y en a).
// Rien n'est enregistré avant la relecture.

interface Act {
  id: string; day_id: string; slot: string; position: number; title: string; category: string | null; place_id: string | null;
  verdict: Verdict | null; rating: number | null; pros: string | null; cons: string | null;
}
interface Review { verdict: Verdict | null; rating: number | null; pros: string; cons: string; price: number | null; unit: 'total' | 'night' | 'person' }

const SLOT_ORDER = ['morning', 'lunch', 'afternoon', 'dinner', 'evening'];

export default function AvisOral() {
  const { trip } = useLocalSearchParams<{ trip: string }>();
  const tripId = String(trip ?? '');
  const router = useRouter();
  const { session } = useAuth();
  const me = session?.user.id;
  const draftKey = `friendtrip:avis-oral:${tripId}`;

  const [acts, setActs] = useState<Act[]>([]);
  const [dayNum, setDayNum] = useState<Map<string, number>>(new Map());
  const [photo, setPhoto] = useState<Map<string, string>>(new Map());
  const [texts, setTexts] = useState<Record<string, string>>({});
  const [i, setI] = useState(0);
  const [phase, setPhase] = useState<'load' | 'dicter' | 'relire'>('load');
  const [reviews, setReviews] = useState<Record<string, Review>>({});
  const [busy, setBusy] = useState<'ai' | 'save' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ready = useRef(false);

  useEffect(() => {
    if (!tripId || !me) return;
    (async () => {
      const [{ data: t }, { data: d }, { data: a }, ph, saved] = await Promise.all([
        supabase.from('trips').select('owner_id').eq('id', tripId).maybeSingle(),
        supabase.from('trip_days').select('id, day_index').eq('trip_id', tripId),
        supabase.from('activities').select('id, day_id, slot, position, title, category, place_id, verdict, rating, pros, cons').eq('trip_id', tripId),
        listTripPhotos(tripId).catch(() => []),
        AsyncStorage.getItem(draftKey).catch(() => null),
      ]);
      if (!t || t.owner_id !== me) { setError('Seul l’auteur du voyage peut donner son avis ici.'); setPhase('dicter'); return; }
      const nums = new Map(((d ?? []) as { id: string; day_index: number }[]).map((x) => [x.id, x.day_index]));
      const list = ((a ?? []) as Act[]).slice().sort((x, y) =>
        (nums.get(x.day_id) ?? 0) - (nums.get(y.day_id) ?? 0) || SLOT_ORDER.indexOf(x.slot) - SLOT_ORDER.indexOf(y.slot) || x.position - y.position);
      const firstPhoto = new Map<string, string>();
      for (const p of ph) if (p.activity_id && p.url && !firstPhoto.has(p.activity_id)) firstPhoto.set(p.activity_id, p.url);
      setDayNum(nums); setActs(list); setPhoto(firstPhoto);
      // On commence par les adresses pas encore notées ; un brouillon en cours est repris.
      let start = Math.max(0, list.findIndex((x) => !x.verdict && !x.pros && !x.cons));
      if (saved) { try { const s = JSON.parse(saved); setTexts(s.texts ?? {}); if (Number.isInteger(s.i)) start = Math.min(s.i, Math.max(0, list.length - 1)); } catch { /* */ } }
      setI(start); setPhase('dicter'); ready.current = true;
    })();
  }, [tripId, me, draftKey]);

  useEffect(() => {
    if (!ready.current) return;
    const t = setTimeout(() => AsyncStorage.setItem(draftKey, JSON.stringify({ texts, i })).catch(() => null), 500);
    return () => clearTimeout(t);
  }, [texts, i, draftKey]);

  const said = useMemo(() => acts.filter((a) => (texts[a.id] ?? '').trim().length >= 3), [acts, texts]);
  const cur = acts[i];

  async function analyse() {
    if (!said.length) { setError('Dites au moins quelques mots sur une adresse.'); return; }
    setBusy('ai'); setError(null);
    const { data, error: e } = await supabase.functions.invoke('raconter-voyage', {
      body: { mode: 'avis', trip_id: tripId, avis: said.map((a) => ({ i: acts.indexOf(a), nom: a.title, categorie: a.category, texte: texts[a.id] })) },
    });
    const msg = await functionError(e, data);
    setBusy(null);
    if (msg) { setError(msg); return; }
    const next: Record<string, Review> = {};
    for (const r of (data?.reviews ?? []) as (Omit<Review, 'pros' | 'cons'> & { i: number; pros: string | null; cons: string | null })[]) {
      const a = acts[r.i];
      if (a) next[a.id] = { verdict: r.verdict, rating: r.rating, pros: r.pros ?? '', cons: r.cons ?? '', price: r.price, unit: r.unit };
    }
    setReviews(next); setPhase('relire');
  }

  async function save() {
    if (!me) return;
    setBusy('save'); setError(null);
    try {
      for (const a of acts) {
        const r = reviews[a.id];
        if (!r) continue;
        const pros = r.pros.trim() || null; const cons = r.cons.trim() || null;
        const { error: ue } = await supabase.from('activities').update({
          verdict: r.verdict, rating: r.rating, pros, cons, done: true,
          ...(r.price ? { actual_cost: { amount: r.price, unit: r.unit } } : {}),
        }).eq('id', a.id);
        if (ue) throw new Error(ue.message);
        if (!a.place_id) continue;
        // Partagée avec les amis (comme l'écran d'une adresse).
        const { data: existing } = await supabase.from('recommendations').select('id').eq('author_id', me).eq('source_trip_id', tripId).eq('place_id', a.place_id).maybeSingle();
        const reco = {
          comment: [pros && `+ ${pros}`, cons && `− ${cons}`].filter(Boolean).join('\n').slice(0, 1000) || null,
          rating: r.rating, verdict: r.verdict, category: a.category, price: r.price ? { amount: r.price, unit: r.unit } : null,
        };
        if (r.verdict) {
          if (existing) await supabase.from('recommendations').update(reco).eq('id', existing.id);
          else await supabase.from('recommendations').insert({ ...reco, author_id: me, place_id: a.place_id, source_trip_id: tripId, visibility: 'friends' });
        }
      }
      await AsyncStorage.removeItem(draftKey).catch(() => null);
      setBusy(null);
      router.replace({ pathname: '/trip/[id]', params: { id: tripId } });
    } catch (e) {
      setBusy(null);
      setError(`${e instanceof Error ? e.message : 'Enregistrement impossible.'} Vos avis sont gardés : réessayez.`);
    }
  }

  if (phase === 'load') return <Screen><BackHeader fallback={`/trip/${tripId}`} /><Text style={type.body}>Chargement…</Text></Screen>;

  if (!acts.length) {
    return (
      <Screen>
        <BackHeader fallback={`/trip/${tripId}`} />
        {error ? <ErrorText>{error}</ErrorText> : <Text style={type.body}>Ce voyage n’a pas encore d’adresse. Ajoutez-en d’abord (par vos photos, un récit ou à la main).</Text>}
      </Screen>
    );
  }

  // ---------- 2. Relire ce que l'IA a compris ----------
  if (phase === 'relire') {
    const done = acts.filter((a) => reviews[a.id]);
    return (
      <Screen key="relire">
        <BackHeader fallback={`/trip/${tripId}`} />
        <Text accessibilityRole="header" style={type.title}>Vos avis</Text>
        <Text style={[type.body, { color: colors.muted, marginTop: 2, marginBottom: space.lg }]}>Vérifiez, corrigez si besoin, puis enregistrez.</Text>
        {done.map((a) => {
          const r = reviews[a.id];
          const set = (patch: Partial<Review>) => setReviews((m) => ({ ...m, [a.id]: { ...m[a.id], ...patch } }));
          return (
            <Card key={a.id}>
              <Text style={type.small}>{categoryOf(a.category)?.label ?? 'Adresse'} · Jour {dayNum.get(a.day_id) ?? '?'}</Text>
              <Text style={{ fontFamily: fonts.bold, fontSize: 17, color: colors.ink, marginBottom: space.sm }}>{a.title}</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: space.sm }}>
                {VERDICTS.map((v) => {
                  const on = r.verdict === v.value;
                  return (
                    <Pressable key={v.value} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => set({ verdict: on ? null : v.value })}
                      style={{ paddingVertical: 8, paddingHorizontal: 12, borderRadius: radius.pill, backgroundColor: on ? v.bg : colors.card, borderWidth: 1.5, borderColor: on ? v.color : colors.line }}>
                      <Text style={{ fontFamily: fonts.semibold, fontSize: 14, color: on ? v.color : colors.ink }}>{v.emoji} {v.short}</Text>
                    </Pressable>
                  );
                })}
              </View>
              <Stars value={r.rating} onChange={(n) => set({ rating: n === r.rating ? null : n })} />
              <View style={{ height: space.sm }} />
              <Field label="Ce que vous avez aimé" value={r.pros} onChangeText={(v) => set({ pros: v })} multiline boxHeight={70} maxLength={600} />
              <Field label="Moins bien" value={r.cons} onChangeText={(v) => set({ cons: v })} multiline boxHeight={70} maxLength={600} />
              <Text style={[type.small, { color: colors.muted }]}>Vous avez dit : « {texts[a.id]?.trim()} »</Text>
            </Card>
          );
        })}
        {error ? <ErrorText>{error}</ErrorText> : null}
        <Button label={busy === 'save' ? 'Enregistrement…' : `Enregistrer ${done.length} avis`} loading={busy === 'save'} onPress={save} />
        <Button label="Revenir à mes avis" variant="ghost" disabled={!!busy} onPress={() => setPhase('dicter')} />
      </Screen>
    );
  }

  // ---------- 1. Une adresse à la fois : on dit ce qu'on en a pensé ----------
  const pic = cur ? photo.get(cur.id) : undefined;
  const last = i >= acts.length - 1;
  return (
    <Screen key="dicter">
      <BackHeader fallback={`/trip/${tripId}`} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, marginBottom: space.sm }}>
        <View style={{ flex: 1 }}>
          <Text accessibilityRole="header" style={type.title}>Votre avis</Text>
          <Text style={[type.small, { marginTop: 2 }]}>Adresse {i + 1} sur {acts.length} · {said.length} avis donné{said.length > 1 ? 's' : ''}</Text>
        </View>
        <Image source={MASCOT.souvenir} style={{ width: 64, height: 64 }} contentFit="contain" accessibilityLabel={MASCOT_NAME} />
      </View>
      <View style={{ height: 6, borderRadius: 3, backgroundColor: colors.line, marginBottom: space.md, overflow: 'hidden' }}>
        <View style={{ width: `${((i + 1) / acts.length) * 100}%`, height: 6, backgroundColor: colors.coral }} />
      </View>

      {cur ? (
        <Card>
          {pic ? <Image source={{ uri: pic }} style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: radius.md, marginBottom: space.sm }} contentFit="cover" accessibilityLabel={cur.title} /> : null}
          <Text style={type.small}>{categoryOf(cur.category)?.label ?? 'Adresse'} · Jour {dayNum.get(cur.day_id) ?? '?'}</Text>
          <Text style={{ fontFamily: fonts.bold, fontSize: 20, color: colors.ink, marginBottom: space.sm }}>{cur.title}</Text>
          <StoryBox key={cur.id} value={texts[cur.id] ?? ''} onChange={(v) => setTexts((m) => ({ ...m, [cur.id]: v }))} label="Qu’en avez-vous pensé ?"
            placeholder="Touchez « Dicter » et parlez : c’était bien ? Qu’avez-vous aimé, moins aimé ? Combien ça a coûté ?" />
        </Card>
      ) : null}

      {error ? <ErrorText>{error}</ErrorText> : null}
      <View style={{ flexDirection: 'row', gap: space.sm }}>
        <View style={{ flex: 1 }}>
          <Button label="Précédent" variant="outline" disabled={i === 0} onPress={() => setI((x) => Math.max(0, x - 1))} />
        </View>
        <View style={{ flex: 1 }}>
          <Button label={last ? 'Terminé' : (texts[cur?.id ?? '']?.trim() ? 'Suivant' : 'Passer')} onPress={() => (last ? analyse() : setI((x) => x + 1))}
            loading={busy === 'ai'} />
        </View>
      </View>
      {said.length && !last ? (
        <Button label={busy === 'ai' ? 'FriendTrip lit vos avis…' : said.length > 1 ? `J’ai fini : mettre en forme mes ${said.length} avis` : 'J’ai fini : mettre en forme mon avis'} icon="sparkles-outline" variant="ghost"
          loading={busy === 'ai'} onPress={analyse} />
      ) : null}
      <Text style={[type.small, { marginTop: space.sm }]}>FriendTrip reprend uniquement vos mots. Vous relisez tout avant l’enregistrement.</Text>
    </Screen>
  );
}
