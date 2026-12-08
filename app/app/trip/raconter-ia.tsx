import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Linking, Platform, Pressable, Text, View } from 'react-native';
import { BackHeader } from '@/components/Header';
import { PlaceSearchField } from '@/components/PlaceSearchField';
import { Button, Card, ErrorText, Field, Screen } from '@/components/ui';
import { categoryOf, mapsUrl, verdictOf, type Category, type Slot } from '@/lib/addresses';
import { useAuth } from '@/lib/auth';
import { resolveGoogle } from '@/lib/google';
import { liveCity } from '@/lib/livecoords';
import { supabase } from '@/lib/supabase';
import { MAX_PHOTOS_PER_ADDRESS, pickTripPhotos, uploadTripPhotos } from '@/lib/tripPhotos';
import { Image } from 'expo-image';
import { colors, fieldShadow, fonts, HIT, radius, space, type } from '@/lib/theme';

// « Racontez votre voyage à l'IA » : la personne écrit ou dicte son voyage, l'IA relève les lieux cités
// avec son avis ; on relit la liste, on décoche ce qui est faux, puis tout est ajouté jour par jour.

interface Stop { id: string; label: string; country_code: string | null; position: number }
interface Day { id: string; day_index: number; stop_id: string | null }
interface Found {
  name: string; city: string | null; day: number | null; category: Category; slot: Slot | null;
  verdict: 'yes' | 'meh' | 'no' | null; rating: number | null; pros: string | null; cons: string | null;
  price: number | null; unit: 'total' | 'night' | 'person'; keep: boolean;
  /** Vérification Google : lieu retrouvé (adresse, lien) ou non. */
  g?: { status: 'loading' | 'found' | 'missing' | 'off'; placeId?: string | null; googleId?: string | null; address?: string | null };
  editing?: boolean; query?: string;
  /** Photos choisies dans la galerie, envoyées à l'enregistrement. */
  photos?: string[];
}

const strip = (x: string) => x.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

export default function RaconterIA() {
  const { trip: tripId } = useLocalSearchParams<{ trip: string }>();
  const router = useRouter();
  const { session } = useAuth();
  const me = session?.user.id;

  const [stops, setStops] = useState<Stop[]>([]);
  const [days, setDays] = useState<Day[]>([]);
  const [text, setText] = useState('');
  const [items, setItems] = useState<Found[] | null>(null);
  const [busy, setBusy] = useState<'ai' | 'save' | null>(null);
  const [progress, setProgress] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!tripId) return;
    Promise.all([
      supabase.from('trip_stops').select('id, label, country_code, position').eq('trip_id', tripId).order('position'),
      supabase.from('trip_days').select('id, day_index, stop_id').eq('trip_id', tripId).order('day_index'),
    ]).then(([s, d]) => { setStops((s.data ?? []) as Stop[]); setDays((d.data ?? []) as Day[]); });
  }, [tripId]);

  // Dictée vocale sur le web (Chrome, Safari). Sur téléphone, le micro du clavier fait la même chose.
  const rec = useRef<{ stop: () => void } | null>(null);
  const [listening, setListening] = useState(false);
  const SR = Platform.OS === 'web' && typeof window !== 'undefined'
    ? ((window as unknown as Record<string, unknown>).SpeechRecognition ?? (window as unknown as Record<string, unknown>).webkitSpeechRecognition) as (new () => any) | undefined
    : undefined;
  function toggleDictation() {
    if (!SR) return;
    if (listening) { rec.current?.stop(); return; }
    const r = new SR();
    r.lang = 'fr-FR'; r.continuous = true; r.interimResults = false;
    r.onresult = (e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => {
      let add = '';
      for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) add += e.results[i][0].transcript;
      if (add) setText((t) => (t ? `${t.trimEnd()} ${add.trim()}` : add.trim()));
    };
    r.onend = () => setListening(false);
    r.onerror = () => setListening(false);
    rec.current = r; r.start(); setListening(true);
  }

  async function analyse() {
    if (text.trim().length < 20) { setError('Racontez un peu plus votre voyage (quelques phrases).'); return; }
    rec.current?.stop();
    setBusy('ai'); setError(null);
    const { data, error: e } = await supabase.functions.invoke('raconter-voyage', { body: { trip_id: tripId, text } });
    setBusy(null);
    const msg = (data as { error?: string } | null)?.error;
    if (e || msg) {
      let m = msg;
      try { m = m ?? (await (e as { context?: Response })?.context?.json())?.error; } catch { /* */ }
      setError(m ?? 'L’IA n’a pas pu lire votre récit. Réessayez.');
      return;
    }
    const list = ((data?.places ?? []) as Omit<Found, 'keep'>[]).map((p) => ({ ...p, keep: true }));
    if (!list.length) { setError('Aucun lieu précis trouvé dans votre récit. Citez les noms : hôtel, restaurants, visites…'); return; }
    setItems(list);
    checkGoogle(list);
  }

  // Chaque lieu cité est cherché sur Google, autour de la ville du jour : adresse + lien pour vérifier.
  async function checkGoogle(list: Found[]) {
    setItems(list.map((x) => ({ ...x, g: { status: 'loading' } })));
    const near = new Map<string, Promise<{ lat: number; lng: number } | null>>();
    await Promise.all(list.map(async (f, i) => {
      const stop = stops.find((st) => st.id === dayFor(f)?.stop_id) ?? stops[0];
      if (stop && !near.has(stop.id)) near.set(stop.id, liveCity(stop.label, stop.country_code));
      const n = stop ? await near.get(stop.id)! : null;
      const r = await resolveGoogle({ name: f.name, city: f.city ?? stop?.label ?? null, cc: stop?.country_code ?? null, near: n, kind: 'place' });
      const g: Found['g'] = r === null ? { status: 'off' } : r.found && r.place_id
        ? { status: 'found', placeId: r.place_id, googleId: r.google_id ?? null, address: r.address ?? null } : { status: 'missing' };
      setItems((l) => l && l.map((x, j) => (j === i ? { ...x, g } : x)));
    }));
  }

  // Jour d'une adresse : celui donné par l'IA, sinon le premier jour de la ville citée, sinon le premier jour.
  function dayFor(f: Found): Day | undefined {
    if (f.day) { const d = days.find((x) => x.day_index === f.day); if (d) return d; }
    if (f.city) {
      const st = stops.find((s) => strip(s.label).includes(strip(f.city!)) || strip(f.city!).includes(strip(s.label)));
      const d = st && days.find((x) => x.stop_id === st.id);
      if (d) return d;
    }
    return days[0];
  }

  async function saveAll() {
    if (!me || !tripId || !items) return;
    const chosen = items.filter((x) => x.keep);
    if (!chosen.length) { setError('Cochez au moins une adresse.'); return; }
    setBusy('save'); setError(null);
    const nearBy = new Map<string, { lat: number; lng: number } | null>();
    const { data: already } = await supabase.from('activities').select('place_id').eq('trip_id', tripId);
    const have = new Set((already ?? []).map((a) => a.place_id).filter(Boolean));
    let firstDay: string | null = null;
    let added = 0;
    try {
      for (let i = 0; i < chosen.length; i++) {
        const f = chosen[i];
        setProgress(`Ajout de ${f.name} (${i + 1}/${chosen.length})…`);
        const day = dayFor(f);
        if (!day) continue;
        const stop = stops.find((s) => s.id === day.stop_id) ?? stops[0];
        if (stop && !nearBy.has(stop.id)) nearBy.set(stop.id, await liveCity(stop.label, stop.country_code));
        const near = stop ? nearBy.get(stop.id) ?? null : null;
        let pid = f.g?.status === 'found' ? f.g.placeId ?? null : null;
        if (!pid && f.g?.status !== 'missing') {
          const g = await resolveGoogle({ name: f.name, city: f.city ?? stop?.label ?? null, cc: stop?.country_code ?? null, near, kind: 'place' });
          pid = g?.found ? g.place_id ?? null : null;
        }
        if (pid && have.has(pid)) continue; // déjà dans le voyage
        if (!pid) {
          const { data: p, error: pe } = await supabase.from('places').insert({
            provider: 'user', name: f.name, address: f.city ?? stop?.label ?? null, country_code: stop?.country_code ?? null, category: f.category, created_by: me,
          }).select('id').single();
          if (pe || !p) throw new Error(pe?.message ?? 'Lieu non enregistré.');
          pid = p.id as string;
        }
        have.add(pid);
        const slot = f.slot ?? categoryOf(f.category)?.slot ?? 'afternoon';
        const { count } = await supabase.from('activities').select('id', { count: 'exact', head: true }).eq('day_id', day.id).eq('slot', slot);
        const { data: act, error: ie } = await supabase.from('activities').insert({
          trip_id: tripId, day_id: day.id, position: count ?? 0, origin: 'user', title: f.name, category: f.category, slot, place_id: pid,
          rating: f.rating, verdict: f.verdict, pros: f.pros, cons: f.cons, actual_cost: f.price ? { amount: f.price, unit: f.unit } : null, done: true,
        }).select('id').single();
        if (ie || !act) throw new Error(ie?.message ?? 'Adresse non enregistrée.');
        if (f.photos?.length) {
          setProgress(`Envoi des photos de ${f.name}…`);
          await uploadTripPhotos({ me, tripId, activityId: act.id as string, uris: f.photos });
        }
        if (f.verdict) {
          await supabase.from('recommendations').insert({
            author_id: me, place_id: pid, source_trip_id: tripId, visibility: 'friends', rating: f.rating, verdict: f.verdict, category: f.category,
            comment: [f.pros && `+ ${f.pros}`, f.cons && `− ${f.cons}`].filter(Boolean).join('\n').slice(0, 1000) || null,
            price: f.price ? { amount: f.price, unit: f.unit } : null,
          });
        }
        firstDay = firstDay ?? day.id;
        added++;
      }
      setBusy(null);
      router.replace({ pathname: '/trip/[id]', params: { id: tripId, jour: firstDay ?? '', ajoutees: String(added) } });
    } catch (e) {
      setBusy(null);
      setError(`${added ? `${added} adresse${added > 1 ? 's' : ''} ajoutée${added > 1 ? 's' : ''}. ` : ''}${e instanceof Error ? e.message : 'Enregistrement impossible.'}`);
    }
  }

  const set = (i: number, patch: Partial<Found>) => setItems((l) => l && l.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  return (
    <Screen header={<BackHeader title="Raconter à l’IA" fallback={`/trip/${tripId}`} />}>
      {!items ? (
        <>
          <Text style={[type.body, { marginBottom: space.md }]}>
            Racontez votre voyage comme à un ami : où vous avez dormi, mangé, ce que vous avez visité, ce que vous avez aimé ou moins aimé.
            L’IA relève les lieux que vous citez, vous vérifiez, puis tout s’ajoute jour par jour.
          </Text>
          <Field label="Votre récit" value={text} onChangeText={setText} multiline maxLength={8000} boxHeight={240}
            placeholder="Ex. : Le premier soir on a dormi à l’hôtel Artemide, super bien placé. On a dîné chez Roscioli, incroyable mais un peu cher. Le lendemain matin, le Colisée : trop de monde…"
            hint={SR ? undefined : 'Astuce : touchez le micro 🎤 de votre clavier pour dicter au lieu d’écrire.'} />
          {SR ? (
            <Pressable accessibilityRole="button" accessibilityLabel={listening ? 'Arrêter la dictée' : 'Dicter mon récit'} onPress={toggleDictation}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', minHeight: HIT, paddingHorizontal: 16, borderRadius: 999, marginTop: -space.sm, marginBottom: space.md,
                backgroundColor: listening ? colors.primary : colors.card, ...(listening ? {} : fieldShadow) }}>
              <Ionicons name={listening ? 'stop' : 'mic'} size={18} color={listening ? '#FFFFFF' : colors.ink} />
              <Text style={{ fontFamily: fonts.semibold, fontSize: 15, color: listening ? '#FFFFFF' : colors.ink }}>{listening ? 'J’écoute… touchez pour arrêter' : 'Dicter'}</Text>
            </Pressable>
          ) : null}
          {error ? <ErrorText>{error}</ErrorText> : null}
          <Button label={busy === 'ai' ? 'L’IA lit votre récit…' : 'Trouver mes adresses'} icon="sparkles-outline" loading={busy === 'ai'} onPress={analyse} />
          <Text style={[type.small, { marginTop: space.sm }]}>L’IA n’ajoute aucun lieu que vous n’avez pas cité. Rien n’est enregistré avant votre validation.</Text>
        </>
      ) : (
        <>
          <Text style={[type.body, { marginBottom: space.md }]}>
            {items.length} adresse{items.length > 1 ? 's' : ''} trouvée{items.length > 1 ? 's' : ''}. Décochez celles qui sont fausses, changez le jour si besoin.
            Vous pourrez ensuite ajouter à la main celles qui manquent.
          </Text>
          {items.map((f, i) => {
            const cat = categoryOf(f.category);
            const v = verdictOf(f.verdict);
            const d = dayFor(f);
            return (
              <Card key={i} style={{ opacity: f.keep ? 1 : 0.5 }}>
                <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: f.keep }} accessibilityLabel={`Garder ${f.name}`} onPress={() => set(i, { keep: !f.keep })}
                  style={{ flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' }}>
                  <Ionicons name={f.keep ? 'checkmark-circle' : 'ellipse-outline'} size={26} color={f.keep ? colors.ink : '#B8B2A8'} />
                  <View style={{ flex: 1 }}>
                    <Text style={[type.small, { fontFamily: fonts.semibold }]}>{cat?.label ?? 'Adresse'}{f.city ? ` · ${f.city}` : ''}</Text>
                    <Text style={{ fontFamily: fonts.semibold, fontSize: 17, color: colors.ink }}>{f.name}</Text>
                    {v ? <Text style={{ fontFamily: fonts.bold, fontSize: 13, color: v.color, marginTop: 2 }}>{v.emoji} {v.short}{f.rating ? ` · ${f.rating}/5` : ''}</Text> : null}
                    {f.pros ? <Text style={[type.small, { color: colors.ink, marginTop: 2 }]}>+ {f.pros}</Text> : null}
                    {f.cons ? <Text style={[type.small, { color: colors.ink }]}>− {f.cons}</Text> : null}
                  </View>
                </Pressable>
                <GoogleCheck f={f} cityLabel={f.city ?? stops.find((st) => st.id === d?.stop_id)?.label ?? null}
                  onEdit={() => set(i, { editing: !f.editing, query: f.query ?? f.name })} />
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginLeft: 34, marginTop: space.sm }}>
                  {(f.photos ?? []).map((u) => (
                    <View key={u} style={{ width: 72, height: 72 }}>
                      <Image source={{ uri: u }} style={{ width: 72, height: 72, borderRadius: radius.md, backgroundColor: colors.chip }} contentFit="cover" accessibilityLabel={`Photo de ${f.name}`} />
                      <Pressable accessibilityRole="button" accessibilityLabel="Retirer cette photo" hitSlop={10} onPress={() => set(i, { photos: (f.photos ?? []).filter((x) => x !== u) })}
                        style={{ position: 'absolute', top: 3, right: 3, width: 22, height: 22, borderRadius: 11, backgroundColor: 'rgba(20,33,61,.65)', alignItems: 'center', justifyContent: 'center' }}>
                        <Ionicons name="close" size={14} color="#FFFFFF" />
                      </Pressable>
                    </View>
                  ))}
                  {(f.photos?.length ?? 0) < MAX_PHOTOS_PER_ADDRESS ? (
                    <Pressable accessibilityRole="button" accessibilityLabel={`Ajouter des photos de ${f.name}`}
                      onPress={async () => {
                        const got = await pickTripPhotos(MAX_PHOTOS_PER_ADDRESS - (f.photos?.length ?? 0));
                        if (got.length) set(i, { photos: [...(f.photos ?? []), ...got.map((x) => x.uri)], keep: true });
                      }}
                      style={{ height: 72, paddingHorizontal: 14, borderRadius: radius.md, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center', gap: 2, ...fieldShadow }}>
                      <Ionicons name="camera-outline" size={22} color={colors.ink} />
                      <Text style={[type.small, { fontSize: 12, color: colors.ink }]}>{f.photos?.length ? 'Ajouter' : 'Photos'}</Text>
                    </Pressable>
                  ) : null}
                </View>
                {f.editing ? (
                  <View style={{ marginLeft: 34, marginTop: space.sm }}>
                    <PlaceSearchField autoSearch label="Chercher le bon lieu sur Google" value={f.query ?? f.name} near={null}
                      cc={stops.find((st) => st.id === d?.stop_id)?.country_code ?? null}
                      onChangeText={(v) => set(i, { query: v })}
                      onPicked={(r) => set(i, { name: r.name, editing: false, keep: true,
                        g: r.placeId ? { status: 'found', placeId: r.placeId, googleId: null, address: r.address } : { status: 'missing' } })} />
                  </View>
                ) : null}
                {days.length > 1 ? (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: space.sm, marginLeft: 34 }}>
                    {days.map((x) => (
                      <Pressable key={x.id} accessibilityRole="radio" accessibilityState={{ selected: d?.id === x.id }} onPress={() => set(i, { day: x.day_index })}
                        style={{ minHeight: 34, paddingHorizontal: 12, borderRadius: radius.pill, justifyContent: 'center', backgroundColor: d?.id === x.id ? colors.ink : colors.chip }}>
                        <Text style={{ fontFamily: fonts.semibold, fontSize: 13, color: d?.id === x.id ? '#FFFFFF' : colors.ink }}>Jour {x.day_index}</Text>
                      </Pressable>
                    ))}
                  </View>
                ) : null}
              </Card>
            );
          })}
          {error ? <ErrorText>{error}</ErrorText> : null}
          {busy === 'save' ? <Text style={[type.small, { marginBottom: space.sm }]}>{progress}</Text> : null}
          <Button label={busy === 'save' ? 'Ajout en cours…' : `Ajouter ${items.filter((x) => x.keep).length} adresse${items.filter((x) => x.keep).length > 1 ? 's' : ''}`}
            loading={busy === 'save'} onPress={saveAll} />
          <Button label="Modifier mon récit" variant="ghost" onPress={() => { setItems(null); setError(null); }} disabled={!!busy} />
        </>
      )}
    </Screen>
  );
}

// Ligne « vérifié sur Google » sous chaque adresse trouvée par l'IA.
function GoogleCheck({ f, cityLabel, onEdit }: { f: Found; cityLabel: string | null; onEdit: () => void }) {
  const g = f.g;
  if (!g || g.status === 'off') return null;
  const link = (label: string, icon: 'navigate-outline' | 'search', onPress: () => void) => (
    <Pressable accessibilityRole="link" onPress={onPress} hitSlop={6} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 36 }}>
      <Ionicons name={icon} size={15} color={colors.lagoonDark} />
      <Text style={{ fontFamily: fonts.semibold, fontSize: 14, color: colors.lagoonDark }}>{label}</Text>
    </Pressable>
  );
  return (
    <View style={{ marginLeft: 34, marginTop: space.sm }}>
      {g.status === 'loading' ? <Text style={type.small}>Recherche sur Google…</Text> : null}
      {g.status === 'found' ? (
        <View style={{ flexDirection: 'row', gap: 6, alignItems: 'flex-start' }}>
          <Ionicons name="location" size={16} color={colors.ink} style={{ marginTop: 2 }} />
          <Text style={[type.small, { flex: 1, color: colors.ink }]} numberOfLines={2}>{g.address ?? 'Trouvé sur Google'}</Text>
        </View>
      ) : null}
      {g.status === 'missing' ? <Text style={type.small}>Pas trouvé automatiquement sur Google.</Text> : null}
      {g.status !== 'loading' ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: space.md }}>
          {g.status === 'found' ? link('Voir sur Google Maps', 'navigate-outline', () => Linking.openURL(mapsUrl(f.name, g.address ?? cityLabel, g.googleId))) : null}
          {link(f.editing ? 'Fermer la recherche' : g.status === 'found' ? 'Pas le bon lieu ?' : 'Chercher sur Google', 'search', onEdit)}
        </View>
      ) : null}
    </View>
  );
}

