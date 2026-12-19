import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { CalendarField } from '@/components/CalendarField';
import { CityField } from '@/components/CityField';
import { CountryPicker } from '@/components/CountryPicker';
import { DraftBanner } from '@/components/DraftBanner';
import { PlacesReview } from '@/components/PlacesReview';
import { StoryBox } from '@/components/StoryBox';
import { TransportPicker, type Transport } from '@/components/TransportPicker';
import { TripyWorking } from '@/components/TripyWorking';
import { Avatar, Button, Card, ErrorText, Field, Screen, VisibilityPicker } from '@/components/ui';
import { addCompanions, type Mate } from '@/lib/companions';
import { MASCOT, MASCOT_NAME } from '@/lib/mascot';
import { Image } from 'expo-image';
import { myFriends } from '@/lib/social';
import { useAuth } from '@/lib/auth';
import { buildTripFromPhotos, pickPhotoFiles } from '@/lib/photoTrip';
import { checkGoogle, clearDraft, daysBetween, functionError, loadDraft, saveDraft, savePlaces, strip, type Found } from '@/lib/narrate';
import { supabase } from '@/lib/supabase';
import { colors, fieldShadow, fonts, space, type } from '@/lib/theme';
import type { Country, Visibility } from '@/lib/types';

// « Raconte-moi ton voyage » en un seul écran : la personne raconte (écrit ou voix), l'IA en tire le voyage
// (titre, villes, dates, transports) et les adresses ; on relit une seule page, puis tout est créé d'un coup.
// Tant que ce n'est pas validé, tout est gardé sur l'appareil (brouillon repris à la prochaine ouverture).

interface StopDraft { label: string; country: Country | null; transports: Transport[]; nights: number | null }
interface TripDraft { title: string; stops: StopDraft[]; start: string; end: string; days: string; period: string; visibility: Visibility }
interface AiTrip { title: string; start: string | null; end: string | null; period: string | null; days: number | null; stops: { city: string; country: string | null; nights: number | null; transports: Transport[] }[] }

const EMPTY_STOP: StopDraft = { label: '', country: null, transports: [], nights: null };

export function RaconterRapide({ onManual }: { onManual: () => void }) {
  const router = useRouter();
  const { session } = useAuth();
  const me = session?.user.id;
  const draftKey = me ? `triply:recit:${me}:nouveau` : null;

  const [text, setText] = useState('');
  const [trip, setTrip] = useState<TripDraft | null>(null);
  const [items, setItems] = useState<Found[]>([]);
  const [createdTripId, setCreatedTripId] = useState<string | null>(null);
  const [busy, setBusy] = useState<'ai' | 'save' | 'photos' | null>(null);
  const [photoNote, setPhotoNote] = useState<string | null>(null);
  const [progress, setProgress] = useState('');
  const [error, setError] = useState<string | null>(null);
  // Erreurs liées aux photos : affichées juste sous le bouton « Choisir mes photos » (sinon cachées sous la barre du bas).
  const [photoError, setPhotoError] = useState<string | null>(null);
  // Photos publiées avec le voyage, ou seulement lues pour la date et le lieu (aucune photo envoyée ni affichée).
  const [keepPhotos, setKeepPhotos] = useState(true);
  const [restored, setRestored] = useState<string | null>(null);
  const [pickerFor, setPickerFor] = useState<number | null>(null);
  const [friends, setFriends] = useState<Mate[]>([]);
  const [mates, setMates] = useState<Set<string>>(new Set());
  const ready = useRef(false);

  useEffect(() => { if (me) myFriends(me).then((f) => setFriends(f as Mate[])).catch(() => null); }, [me]);

  // Brouillon : repris à l'ouverture, puis gardé à chaque changement.
  useEffect(() => {
    if (!draftKey) return;
    loadDraft<{ text: string; trip: TripDraft | null; items: Found[]; createdTripId: string | null }>(draftKey).then((d) => {
      if (d && (d.text?.trim() || d.trip)) {
        setText(d.text ?? ''); setTrip(d.trip ?? null);
        // Les photos choisies ne survivent pas à la fermeture de l'appli (liens temporaires) : on les retire du brouillon.
        setItems((d.items ?? []).map((x) => ({ ...x, photos: (x.photos ?? []).filter((u) => !u.startsWith('blob:')) }))); setCreatedTripId(d.createdTripId ?? null); setRestored(d.savedAt);
      }
      ready.current = true;
    });
  }, [draftKey]);
  useEffect(() => {
    if (!draftKey || !ready.current) return;
    const t = setTimeout(() => { if (text.trim() || trip) saveDraft(draftKey, { text, trip, items, createdTripId }); }, 600);
    return () => clearTimeout(t);
  }, [draftKey, text, trip, items, createdTripId]);

  async function analyse() {
    if (text.trim().length < 20) { setError('Racontez un peu plus votre voyage : où, quand, ce que vous avez fait.'); return; }
    setBusy('ai'); setError(null);
    const { data, error: e } = await supabase.functions.invoke('raconter-voyage', { body: { mode: 'nouveau', text } });
    const msg = await functionError(e, data);
    if (msg) { setBusy(null); setError(msg); return; }
    const ai = data?.trip as AiTrip | null;
    const codes = [...new Set((ai?.stops ?? []).map((s) => s.country).filter(Boolean))] as string[];
    const { data: rows } = codes.length ? await supabase.from('countries').select('code, name_fr, continent').in('code', codes) : { data: [] };
    const byCode = new Map(((rows ?? []) as Country[]).map((c) => [c.code, c]));
    const stops: StopDraft[] = (ai?.stops ?? []).map((s) => ({ label: s.city, country: (s.country && byCode.get(s.country)) || null, transports: s.transports ?? [], nights: s.nights }));
    const next: TripDraft = {
      title: ai?.title ?? '', stops: stops.length ? stops : [{ ...EMPTY_STOP }],
      start: ai?.start ?? '', end: ai?.end ?? '', days: ai?.days ? String(ai.days) : '', period: ai?.period ?? '', visibility: 'public',
    };
    const list = ((data?.places ?? []) as Omit<Found, 'keep'>[]).map((p) => ({ ...p, keep: true }));
    setTrip(next); setItems(list); setBusy(null);
    checkGoogle(list, (f) => stopOfWith(next, f), (i, g) => setItems((l) => l.map((x, j) => (j === i ? { ...x, g } : x))));
  }

  // ---------- Créer le voyage à partir des photos ----------
  async function fromPhotos() {
    setError(null); setPhotoError(null);
    const files = await pickPhotoFiles(() => { setBusy('photos'); setProgress('En attente de vos photos…'); });
    if (!files.length) { setBusy(null); return; }
    setBusy('photos'); setPhotoNote(null); setProgress(`Lecture des photos… 0/${files.length}`);
    try {
      const r = await buildTripFromPhotos(files, setProgress);
      if ('error' in r) {
        setBusy(null);
        setPhotoError(r.error === 'nodate' ? 'Ces photos n’ont pas de date. Choisissez-les depuis votre galerie (pas depuis l’appareil photo), ou racontez votre voyage ci-dessous.'
          : r.error === 'places' ? 'La recherche des lieux n’a pas répondu. Vérifiez votre connexion et réessayez dans un instant.'
          : r.error === 'nogps' ? 'Ces photos n’ont pas de position. Sur iPhone : dans la fenêtre des photos, touchez « Options » en haut et activez « Lieu », puis choisissez-les à nouveau.'
          : 'Aucune photo choisie.');
        return;
      }
      const codes = [...new Set(r.stops.map((s) => s.cc).filter(Boolean))] as string[];
      const { data: rows } = codes.length ? await supabase.from('countries').select('code, name_fr, continent').in('code', codes) : { data: [] };
      const byCode = new Map(((rows ?? []) as Country[]).map((c) => [c.code, c]));
      const stops: StopDraft[] = r.stops.map((s) => ({ label: s.city, country: (s.cc && byCode.get(s.cc)) || null, transports: [], nights: s.days }));
      const cities = [...new Set(r.stops.map((s) => s.city).filter(Boolean))];
      setTrip({
        title: cities.length ? (cities.length > 2 ? `${cities[0]}, ${cities[1]} et plus` : `Voyage à ${cities.join(' et ')}`) : '',
        stops: stops.length ? stops : [{ ...EMPTY_STOP }], start: r.start, end: r.end, days: '', period: '', visibility: 'public',
      });
      setItems(keepPhotos ? r.items : r.items.map((x) => ({ ...x, photos: [] })));
      const missing = r.stats.total - r.stats.located;
      setPhotoNote([
        `${r.stats.total} photo${r.stats.total > 1 ? 's' : ''} lue${r.stats.total > 1 ? 's' : ''} : ${r.items.length} lieu${r.items.length > 1 ? 'x' : ''} retrouvé${r.items.length > 1 ? 's' : ''}.`,
        missing ? `${missing} photo${missing > 1 ? 's' : ''} sans position ${missing > 1 ? 'ont été rangées' : 'a été rangée'} avec les lieux les plus proches dans le temps.` : '',
        r.stats.unnamed ? `${r.stats.unnamed} endroit${r.stats.unnamed > 1 ? 's' : ''} sans nom (balade, route, nature…) ${r.stats.unnamed > 1 ? 'n’ont' : 'n’a'} pas été ajouté${r.stats.unnamed > 1 ? 's' : ''} : ajoutez-les si besoin.` : '',
        r.stats.limited ? 'La limite gratuite de recherche de lieux est atteinte pour aujourd’hui : nommez les lieux manquants vous-même.' : '',
        'Vérifiez chaque nom : touchez une adresse pour la corriger, décochez ce qui n’est pas à garder.',
      ].filter(Boolean).join(' '));
      setBusy(null);
    } catch {
      setBusy(null);
      setPhotoError('Impossible de lire ces photos. Réessayez avec moins de photos, ou racontez votre voyage ci-dessous.');
    }
  }

  // ---------- Jours du voyage, calculés à partir des dates, de la durée ou des nuits par étape ----------
  const plan = useMemo(() => (trip ? planDays(trip, items) : { count: 1, stopOfDay: [0] }), [trip, items]);
  function stopOfWith(t: TripDraft, f: Found) {
    const p = planDays(t, items);
    return toPlaceStop(t.stops[p.stopOfDay[dayIndexWith(t, p, f) - 1] ?? 0]);
  }
  function dayIndexWith(t: TripDraft, p: { count: number; stopOfDay: number[] }, f: Found): number {
    if (f.day && f.day >= 1 && f.day <= p.count) return f.day;
    let si = f.stop && f.stop >= 1 && f.stop <= t.stops.length ? f.stop - 1 : -1;
    if (si < 0 && f.city) si = t.stops.findIndex((s) => s.label && (strip(s.label).includes(strip(f.city!)) || strip(f.city!).includes(strip(s.label))));
    if (si >= 0) { const d = p.stopOfDay.indexOf(si); if (d >= 0) return d + 1; }
    return 1;
  }
  const dayIndexOf = (f: Found) => (trip ? dayIndexWith(trip, plan, f) : 1);
  const stopOf = (f: Found) => (trip ? toPlaceStop(trip.stops[plan.stopOfDay[dayIndexOf(f) - 1] ?? 0]) : undefined);

  async function create() {
    if (!me || !trip) return;
    const stops = trip.stops.filter((s) => s.label.trim());
    if (!stops.length) { setError('Ajoutez au moins une ville.'); return; }
    if (stops.some((s) => !s.country)) { setError('Choisissez chaque ville dans la liste proposée : elle indique son pays.'); return; }
    if (trip.start && trip.end && trip.end < trip.start) { setError('La date de retour est avant la date de départ.'); return; }
    const t = { ...trip, stops };
    const p = planDays(t, items);
    setBusy('save'); setError(null);
    try {
      let tripId = createdTripId;
      let dayIds: string[] = [];
      let stopIds: string[] = [];
      if (!tripId) {
        setProgress('Création du voyage…');
        const fixed = !!(t.start && t.end);
        const { data: row, error: e1 } = await supabase.from('trips').insert({
          owner_id: me, title: t.title.trim() || `Voyage à ${stops[0].label}`, visibility: t.visibility, kind: 'past', status: 'planned',
          start_date: fixed ? t.start : null, end_date: fixed ? t.end : null,
          date_flexibility: fixed ? null : [`${p.count} jour${p.count > 1 ? 's' : ''}`, t.period.trim()].filter(Boolean).join(' — '),
        }).select('id').single();
        if (e1 || !row) throw new Error(e1?.message ?? 'Voyage non créé.');
        tripId = row.id as string;
        const { data: srows, error: e2 } = await supabase.from('trip_stops').insert(stops.map((s, i) => ({
          trip_id: tripId, position: i + 1, label: s.label.trim(), country_code: s.country!.code,
          transport_to_next: i < stops.length - 1 ? (s.transports[0] ?? null) : null,
          transports_to_next: i < stops.length - 1 && s.transports.length ? s.transports : null,
        }))).select('id, position');
        if (e2 || !srows) { await supabase.from('trips').delete().eq('id', tripId); throw new Error(e2?.message ?? 'Étapes non créées.'); }
        stopIds = srows.slice().sort((a, b) => a.position - b.position).map((r) => r.id as string);
        const dates = fixed ? daysBetween(t.start, t.end) : [];
        const { data: drows, error: e3 } = await supabase.from('trip_days').insert(Array.from({ length: p.count }, (_, i) => ({
          trip_id: tripId, day_index: i + 1, date: dates[i] ?? null, stop_id: stopIds[p.stopOfDay[i]] ?? stopIds[0],
        }))).select('id, day_index');
        if (e3 || !drows) { await supabase.from('trips').delete().eq('id', tripId); throw new Error(e3?.message ?? 'Jours non créés.'); }
        dayIds = drows.slice().sort((a, b) => a.day_index - b.day_index).map((r) => r.id as string);
        setCreatedTripId(tripId);
      } else {
        // Reprise après une erreur : le voyage existe déjà, on n'ajoute que ce qui manque.
        const { data: drows } = await supabase.from('trip_days').select('id, day_index').eq('trip_id', tripId).order('day_index');
        dayIds = (drows ?? []).map((r) => r.id as string);
      }
      const r = await savePlaces({
        me, tripId: tripId!, items, onProgress: setProgress,
        dayOf: (f) => { const d = dayIndexWith(t, p, f); const id = dayIds[d - 1] ?? dayIds[0]; return id ? { id, stop: toPlaceStop(stops[p.stopOfDay[d - 1] ?? 0]) } : undefined; },
      });
      if (mates.size) { setProgress('Ajout de vos compagnons…'); await addCompanions(tripId!, me, [...mates]).catch(() => null); }
      if (draftKey) await clearDraft(draftKey);
      setBusy(null); setMates(new Set());
      setText(''); setTrip(null); setItems([]); setCreatedTripId(null); setRestored(null); setPhotoNote(null);
      router.push({ pathname: '/trip/[id]', params: { id: tripId!, jour: r.firstDay ?? '', raconter: '1', ajoutees: String(r.added) } });
    } catch (e) {
      setBusy(null);
      setError(`${e instanceof Error ? e.message : 'Enregistrement impossible.'} Votre récit est gardé : réessayez.`);
    }
  }

  function startOver() {
    setText(''); setTrip(null); setItems([]); setCreatedTripId(null); setRestored(null); setError(null);
    if (draftKey) clearDraft(draftKey);
  }

  const setT = (patch: Partial<TripDraft>) => setTrip((t) => (t ? { ...t, ...patch } : t));
  const setStop = (i: number, patch: Partial<StopDraft>) => setTrip((t) => (t ? { ...t, stops: t.stops.map((s, j) => (j === i ? { ...s, ...patch } : s)) } : t));
  const set = (i: number, patch: Partial<Found>) => setItems((l) => l.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  // Deux adresses pour le même endroit : on garde la première, avec toutes les photos.
  const merge = (i: number) => setItems((l) => {
    if (i <= 0 || i >= l.length) return l;
    const prev = l[i - 1]; const cur = l[i];
    const photos = [...new Set([...(prev.photos ?? []), ...(cur.photos ?? [])])].slice(0, 10);
    return l.flatMap((x, j) => (j === i ? [] : j === i - 1 ? [{ ...prev, photos, keep: true }] : [x]));
  });
  const kept = items.filter((x) => x.keep).length;

  // ---------- 1. Raconter ----------
  if (!trip) {
    return (
      <Screen>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
          <View style={{ flex: 1 }}>
            <Text accessibilityRole="header" style={type.title}>Racontez votre voyage</Text>
          </View>
          <Image source={MASCOT.souvenir} style={{ width: 84, height: 84 }} contentFit="contain" accessibilityLabel={MASCOT_NAME} />
        </View>
        <Text style={[type.body, { color: colors.muted, marginTop: 2, marginBottom: space.lg }]}>
          Comme à un ami : où vous êtes allé·e et quand, où vous avez dormi, mangé, ce que vous avez visité, ce que vous avez aimé ou pas. FriendTrip s’occupe du reste.
        </Text>
        {restored ? <DraftBanner when={restored} onReset={startOver} /> : null}
        {Platform.OS === 'web' ? (
          <Card>
            <Text style={{ fontFamily: fonts.bold, fontSize: 17, color: colors.ink }}>📸 À partir de mes photos</Text>
            <Text style={[type.small, { marginTop: 4, marginBottom: space.sm }]}>
              Choisissez les photos de votre voyage : FriendTrip retrouve les jours, les lieux et le trajet. Vous n’aurez plus qu’à donner votre avis.
            </Text>
            <Text style={[type.small, { marginBottom: space.sm, color: colors.ink }]}>
              Sur iPhone : dans la fenêtre des photos, touchez « Options » en haut, puis activez « Lieu ».
            </Text>
            <Text style={[type.small, { marginBottom: space.sm, color: colors.ink }]}>
              Vos photos aident FriendTrip à refaire votre programme : seuls la date et le lieu sont lus. Vous pouvez aussi ne pas les publier : votre vie privée est respectée.
            </Text>
            {([
              [true, 'Publier mes photos', 'Elles s’affichent avec votre voyage.'],
              [false, 'Garder mes photos privées', 'Je m’en sers seulement pour retrouver les jours et les lieux. Aucune photo n’est envoyée ni affichée.'],
            ] as const).map(([val, titre, aide]) => (
              <Pressable key={titre} accessibilityRole="radio" accessibilityState={{ selected: keepPhotos === val, disabled: !!busy }}
                accessibilityLabel={`${titre}. ${aide}`} disabled={!!busy} onPress={() => setKeepPhotos(val)}
                style={{ flexDirection: 'row', gap: space.sm, alignItems: 'flex-start', minHeight: 44, paddingVertical: 6 }}>
                <Ionicons name={keepPhotos === val ? 'radio-button-on' : 'radio-button-off'} size={22} color={keepPhotos === val ? colors.primary : colors.muted} style={{ marginTop: 1 }} />
                <View style={{ flex: 1 }}>
                  <Text style={[type.label, { fontWeight: '700' }]}>{titre}</Text>
                  <Text style={type.small}>{aide}</Text>
                </View>
              </Pressable>
            ))}
            <Button label={busy === 'photos' ? progress || 'Lecture des photos…' : 'Choisir mes photos'} icon="images-outline"
              loading={busy === 'photos'} disabled={!!busy} onPress={fromPhotos} />
            {busy === 'photos' && progress.startsWith('En attente') ? (
              <View style={{ marginTop: space.sm }}>
                <Text style={type.small}>
                  Après avoir touché ✓, l’iPhone prépare vos photos : avec beaucoup de photos (ou si elles sont sur iCloud), cela peut prendre une minute. Laissez l’écran ouvert.
                </Text>
                <Pressable accessibilityRole="button" onPress={() => { setBusy(null); setProgress(''); }} hitSlop={8} style={{ minHeight: 40, justifyContent: 'center' }}>
                  <Text style={{ fontFamily: fonts.semibold, fontSize: 14, color: colors.lagoonDark }}>Annuler</Text>
                </Pressable>
              </View>
            ) : null}
          </Card>
        ) : null}
        {photoError ? <ErrorText>{photoError}</ErrorText> : null}
        {Platform.OS === 'web' ? <Text style={[type.label, { marginTop: space.sm, marginBottom: space.xs }]}>Pas de photos ? Racontez-le :</Text> : null}
        <StoryBox value={text} onChange={setText} label="Votre récit"
          placeholder="Ex. : En octobre on est partis 4 jours à Rome. On dormait à l’hôtel Artemide, super bien placé. Premier soir chez Roscioli, incroyable mais cher. Le lendemain le Colisée, trop de monde…" />
        {error ? <ErrorText>{error}</ErrorText> : null}
        <Button label={busy === 'ai' ? 'FriendTrip lit votre récit…' : 'Créer mon voyage'} icon="sparkles-outline" loading={busy === 'ai'} disabled={busy === 'photos'} onPress={analyse} />
        <Text style={[type.small, { marginTop: space.sm }]}>
          Vous relisez tout avant l’enregistrement. FriendTrip n’ajoute aucun lieu que vous n’avez pas cité, et garde votre récit sur cet appareil si vous vous arrêtez en route.
        </Text>
        <Pressable accessibilityRole="button" onPress={onManual} hitSlop={8} style={{ minHeight: 44, justifyContent: 'center', marginTop: space.sm }}>
          <Text style={{ fontFamily: fonts.semibold, fontSize: 15, color: colors.lagoonDark }}>Je préfère remplir à la main</Text>
        </Pressable>
        <TripyWorking visible={busy === 'photos' || busy === 'ai' || busy === 'save'}
          title={busy === 'save' ? `${MASCOT_NAME} crée votre voyage…` : busy === 'ai' ? `${MASCOT_NAME} lit votre récit…` : `${MASCOT_NAME} récupère vos photos…`}
          detail={busy === 'ai' ? undefined : progress.startsWith('En attente') ? 'Importation en cours. Sur iPhone, cela peut prendre une minute : laissez l’écran ouvert.' : progress}
          onCancel={busy === 'photos' ? () => { setBusy(null); setProgress(''); } : undefined} />
      </Screen>
    );
  }

  // ---------- 2. Relire puis créer ----------
  const fixed = !!(trip.start && trip.end);
  return (
    <Screen>
      <Text accessibilityRole="header" style={type.title}>Voici votre voyage</Text>
      <Text style={[type.body, { color: colors.muted, marginTop: 2, marginBottom: space.lg }]}>Vérifiez, corrigez si besoin, puis créez-le.</Text>
      {restored ? <DraftBanner when={restored} onReset={startOver} /> : null}
      {photoNote ? (
        <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center', marginBottom: space.md }}>
          <Image source={MASCOT.photo} style={{ width: 56, height: 56 }} contentFit="contain" accessibilityLabel={MASCOT_NAME} />
          <Text style={[type.small, { flex: 1, color: colors.ink }]}>{photoNote}</Text>
        </View>
      ) : null}

      <Card>
        <Field label="Nom du voyage" value={trip.title} onChangeText={(v) => setT({ title: v })} placeholder="Nos 5 jours à Rome" maxLength={80} />
        {trip.stops.map((s, i) => (
          <View key={i} style={{ marginBottom: i < trip.stops.length - 1 ? space.sm : 0 }}>
            <CityField label={trip.stops.length > 1 ? `Étape ${i + 1}` : 'Ville'} value={s.label} country={s.country}
              onChange={(c) => setStop(i, c)} onOtherCountry={() => setPickerFor(i)} />
            {i < trip.stops.length - 1 ? (
              <TransportPicker question={`Pour aller à ${trip.stops[i + 1].label || 'l’étape suivante'}`} value={s.transports} onChange={(v) => setStop(i, { transports: v })} />
            ) : null}
            {trip.stops.length > 1 ? (
              <Pressable accessibilityRole="button" onPress={() => setT({ stops: trip.stops.filter((_, j) => j !== i) })} hitSlop={8} style={{ minHeight: 36, justifyContent: 'center' }}>
                <Text style={{ fontFamily: fonts.semibold, fontSize: 14, color: colors.danger }}>Retirer cette étape</Text>
              </Pressable>
            ) : null}
          </View>
        ))}
        <Pressable accessibilityRole="button" onPress={() => setT({ stops: [...trip.stops, { ...EMPTY_STOP }] })} hitSlop={8} style={{ minHeight: 44, justifyContent: 'center' }}>
          <Text style={{ fontFamily: fonts.semibold, fontSize: 15, color: colors.lagoonDark }}>+ Ajouter une étape</Text>
        </Pressable>

        <View style={{ flexDirection: 'row', gap: space.md, marginTop: space.sm }}>
          <View style={{ flex: 1 }}><CalendarField label="Départ (facultatif)" value={trip.start} onChange={(v) => setT({ start: v, end: trip.end && v && trip.end < v ? '' : trip.end })} /></View>
          <View style={{ flex: 1 }}><CalendarField label="Retour" value={trip.end} onChange={(v) => setT({ end: v })} minDate={trip.start || undefined} /></View>
        </View>
        {!fixed ? (
          <View style={{ flexDirection: 'row', gap: space.md, marginTop: space.sm }}>
            <View style={{ flex: 1 }}>
              <Field label="Combien de jours ?" value={trip.days} onChangeText={(v) => setT({ days: v.replace(/\D/g, '').slice(0, 3) })} keyboardType="number-pad"
                placeholder={String(plan.count)} />
            </View>
            <View style={{ flex: 1.4 }}>
              <Field label="Quand, à peu près ?" value={trip.period} onChangeText={(v) => setT({ period: v })} placeholder="octobre 2026" maxLength={60} />
            </View>
          </View>
        ) : null}
        <Text style={[type.small, { marginTop: 4 }]}>
          {fixed ? `${plan.count} jour${plan.count > 1 ? 's' : ''}.` : 'Pas de dates exactes ? Pas grave : une durée suffit.'}
        </Text>
        <View style={{ marginTop: space.md }}>
          <VisibilityPicker value={trip.visibility} onChange={(v) => setT({ visibility: v })} />
        </View>
      </Card>

      <Card>
        <Text style={type.label}>Avec qui êtes-vous parti ?</Text>
        <Text style={[type.small, { marginTop: 2, marginBottom: space.sm }]}>
          {friends.length ? 'Ils pourront reprendre ce voyage et donner leur propre avis sur chaque adresse.' : 'Vous pourrez ajouter vos compagnons depuis la page du voyage, dès qu’ils seront sur FriendTrip.'}
        </Text>
        {friends.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {friends.map((f) => {
              const on = mates.has(f.id);
              return (
                <Pressable key={f.id} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => setMates((m) => { const n = new Set(m); if (on) n.delete(f.id); else n.add(f.id); return n; })}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6, paddingLeft: 6, paddingRight: 12, borderRadius: 999, backgroundColor: on ? colors.ink : colors.card, ...(on ? {} : fieldShadow) }}>
                  <Avatar path={f.avatar_path} name={f.display_name} size={26} />
                  <Text style={{ fontFamily: fonts.semibold, fontSize: 14, color: on ? '#fff' : colors.ink }}>{f.display_name.split(' ')[0]}</Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}
      </Card>

      <Text style={[type.h2, { marginTop: space.md, marginBottom: space.sm }]}>
        {items.length ? `Vos adresses (${items.length})` : 'Aucune adresse trouvée'}
      </Text>
      {items.length ? (
        <Text style={[type.small, { marginBottom: space.md }]}>Décochez ce qui est faux, vérifiez sur Google, ajoutez des photos. Vous pourrez ajouter les oublis ensuite.</Text>
      ) : (
        <Text style={[type.small, { marginBottom: space.md }]}>Vous pourrez ajouter vos hôtels, restaurants et visites juste après, jour par jour.</Text>
      )}
      <PlacesReview items={items} set={set} onMerge={merge} dayIndexOf={dayIndexOf} stopOf={stopOf}
        days={Array.from({ length: plan.count }, (_, i) => {
          const st = trip.stops[plan.stopOfDay[i]]?.label;
          return { index: i + 1, short: `Jour ${i + 1}`, label: `Jour ${i + 1}${st ? ` — ${st}` : ''}` };
        })} />

      {error ? <ErrorText>{error}</ErrorText> : null}
      {busy === 'save' ? <Text style={[type.small, { marginBottom: space.sm }]}>{progress}</Text> : null}
      <Button label={busy === 'save' ? 'Création…' : kept ? `Créer mon voyage avec ${kept} adresse${kept > 1 ? 's' : ''}` : 'Créer mon voyage'}
        loading={busy === 'save'} onPress={create} />
      <Button label={photoNote ? 'Recommencer' : 'Modifier mon récit'} variant="ghost" disabled={!!busy || !!createdTripId} onPress={() => { setTrip(null); setItems([]); setError(null); setPhotoNote(null); }} />

      <CountryPicker visible={pickerFor !== null} onClose={() => setPickerFor(null)}
        onPick={(c) => { if (pickerFor !== null) setStop(pickerFor, { country: c }); setPickerFor(null); }} />
      <TripyWorking visible={(busy === 'photos' && !progress.startsWith('En attente')) || busy === 'ai' || busy === 'save'}
        title={busy === 'save' ? `${MASCOT_NAME} crée votre voyage…` : busy === 'ai' ? `${MASCOT_NAME} lit votre récit…` : `${MASCOT_NAME} range vos photos…`}
        detail={busy === 'ai' ? undefined : progress} />
    </Screen>
  );
}

function toPlaceStop(s: StopDraft | undefined) {
  return s ? { label: s.label, country_code: s.country?.code ?? null } : undefined;
}

/**
 * Nombre de jours et étape de chaque jour : d'après les dates, sinon la durée donnée,
 * sinon les nuits par étape, sinon assez de jours pour les adresses et les étapes.
 */
export function planDays(t: TripDraft, items: Found[]): { count: number; stopOfDay: number[] } {
  const k = Math.max(1, t.stops.length);
  const nights = t.stops.map((s) => s.nights);
  const allNights = nights.every((n) => n != null) && nights.reduce<number>((a, n) => a + (n ?? 0), 0) > 0;
  let count = t.start && t.end ? daysBetween(t.start, t.end).length
    : Number(t.days) > 0 ? Math.min(60, Number(t.days))
    : allNights ? nights.reduce<number>((a, n) => a + (n ?? 0), 0) + 1
    : Math.max(1, k, ...items.map((f) => f.day ?? 0));
  count = Math.max(1, Math.min(60, count));
  const stopOfDay: number[] = [];
  if (allNights) {
    nights.forEach((n, i) => { for (let j = 0; j < Math.max(1, n ?? 0); j++) stopOfDay.push(i); });
  } else {
    const per = Math.floor(count / k); let extra = count % k;
    for (let i = 0; i < k; i++) { const n = Math.max(1, per + (extra > 0 ? 1 : 0)); if (extra > 0) extra--; for (let j = 0; j < n; j++) stopOfDay.push(i); }
  }
  while (stopOfDay.length < count) stopOfDay.push(k - 1);
  return { count, stopOfDay: stopOfDay.slice(0, count) };
}
