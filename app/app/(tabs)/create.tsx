import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { DestinationAdvisor } from '@/components/DestinationAdvisor';
import { destinationByKey, ROAD_TRIPS, type RoadTrip } from '@/lib/destinations';
import { useEffect, useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import { CountryPicker } from '@/components/CountryPicker';
import { EMPTY_ANSWERS, TripQuestionnaire, type TripAnswers } from '@/components/TripQuestionnaire';
import { BackHeader } from '@/components/Header';
import { Scene } from '@/components/Scene';
import type { SceneKey } from '@/lib/scenes';
import { CalendarField } from '@/components/CalendarField';
import { geocode } from '@/lib/mapbox';
import { Button, Card, Chip, ErrorText, Field, Screen, Segmented, VisibilityPicker } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { listMyBoards } from '@/lib/boards';
import { supabase } from '@/lib/supabase';
import { colors, fonts, HIT, radius, shadow, space, type } from '@/lib/theme';
import type { Country, Visibility } from '@/lib/types';

type Transport = 'plane' | 'car' | 'train' | 'bus' | 'boat' | 'walk';
const TRANSPORTS: { value: Transport; label: string }[] = [
  { value: 'plane', label: '✈️ Avion' }, { value: 'car', label: '🚗 Voiture' }, { value: 'train', label: '🚆 Train' },
  { value: 'bus', label: '🚌 Bus' }, { value: 'boat', label: '⛴️ Bateau' }, { value: 'walk', label: '🚶 À pied' },
];
interface StopDraft { label: string; country: Country | null; transport?: Transport | null }
type Kind = 'future' | 'past';

const splitList = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean);
const numOrNull = (s: string) => (s.trim() === '' ? null : Number(s));

// Réponses du questionnaire -> colonnes JSON du voyage (propres à ce voyage uniquement).
function answersPayload(a: TripAnswers) {
  return {
    travelers: {
      type: a.travelerType, type_other: a.travelerType === 'other' ? a.travelerTypeOther.trim() || null : null,
      count: Math.max(1, Number(a.count) || 1),
      child_ages: a.childAges.split(',').map((x) => Number(x.trim())).filter((n) => Number.isInteger(n) && n >= 0 && n < 18),
      needs: a.needs.trim() || null,
    },
    budget: {
      amount: numOrNull(a.budgetAmount), currency: 'EUR', per: a.budgetPer, flexible: a.budgetFlexible,
      included: {
        transport: a.included.includes('transport'),
        lodging: a.included.includes('lodging'),
        food_activities: a.onsiteIncluded === 'yes',
      },
    },
    preferences: {
      interests: a.interests.filter((x) => x !== 'Autre'),
      interests_other: a.interests.includes('Autre') ? a.interestsOther.trim() || null : null,
      pace: a.pace,
      trending: a.trending, trending_other: a.trending === 'other' ? a.trendingOther.trim() || null : null,
      must_do: splitList(a.mustDo), avoid: splitList(a.avoid),
      restrictions: a.restrictions.trim() || null,
      friend_trip_ids: a.friendTripIds,
      road_trip: a.roadTrip,
      lieux_choisis: a.places,
      budget_sur_place_inclus: a.onsiteIncluded === 'yes' ? true : a.onsiteIncluded === 'no' ? false : null,
    },
  };
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const isDate = (s: string) => DATE_RE.test(s) && !Number.isNaN(new Date(s + 'T12:00:00').getTime());
function daysBetween(start: string, end: string): string[] {
  const out: string[] = [];
  const d = new Date(start + 'T12:00:00'); const e = new Date(end + 'T12:00:00');
  while (d <= e && out.length < 60) { out.push(d.toISOString().slice(0, 10)); d.setDate(d.getDate() + 1); }
  return out;
}

function PathCard({ scene, badge, badgeColor, title, text, tags, onPress }: {
  scene: SceneKey; badge: string; badgeColor: string; title: string; text: string; tags?: string[]; onPress: () => void;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={onPress}
      style={({ pressed }) => ({ backgroundColor: colors.card, borderRadius: radius.xl, overflow: 'hidden', marginBottom: space.md, transform: [{ scale: pressed ? 0.99 : 1 }], ...shadow })}>
      <Scene scene={scene} height={210} ratio={4 / 3}>
        <View style={{ position: 'absolute', top: 12, left: 12, backgroundColor: '#FFFFFF', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 }}>
          <Text style={{ fontFamily: fonts.bold, fontSize: 12, color: badgeColor }}>{badge}</Text>
        </View>
      </Scene>
      <View style={{ padding: space.lg }}>
        <Text style={{ fontFamily: fonts.display, fontSize: 21, color: colors.ink }}>{title}</Text>
        <Text style={[type.small, { fontSize: 14, marginTop: 4 }]}>{text}</Text>
        {tags ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
            {tags.map((t) => <Text key={t} style={{ backgroundColor: colors.chip, fontFamily: fonts.semibold, fontSize: 12, color: colors.ink, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999, overflow: 'hidden' }}>{t}</Text>)}
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

const PLACE_CATEGORIES = ['Restaurant', 'Café', 'Musée', 'Hôtel', 'Activité', 'Shopping', 'Nature'];

// Lieux : on pioche dans « Mes idées » (activités des voyages rangés) ou on ajoute les siens.
function PlacesPage({ value, onChange }: { value: TripAnswers; onChange: (v: TripAnswers) => void }) {
  const { session } = useAuth();
  const me = session!.user.id;
  const [ideas, setIdeas] = useState<{ name: string; trip: string }[]>([]);
  const [name, setName] = useState('');
  const [cat, setCat] = useState('Restaurant');

  useEffect(() => {
    (async () => {
      const boards = await listMyBoards(me);
      if (!boards.length) return;
      const { data: links } = await supabase.from('board_items').select('trip_id').in('board_id', boards.map((b) => b.id));
      const tripIds = [...new Set(((links ?? []) as { trip_id: string }[]).map((l) => l.trip_id))];
      if (!tripIds.length) return;
      const [{ data: acts }, { data: trips }] = await Promise.all([
        supabase.from('activities').select('id, title, trip_id').in('trip_id', tripIds).limit(200),
        supabase.from('trips').select('id, title').in('id', tripIds),
      ]);
      const tt = new Map(((trips ?? []) as { id: string; title: string }[]).map((t) => [t.id, t.title]));
      setIdeas(((acts ?? []) as { title: string; trip_id: string }[]).map((a) => ({ name: a.title, trip: tt.get(a.trip_id) ?? 'Mes idées' })));
    })();
  }, [me]);

  const chosen = (n: string) => value.places.some((p) => p.name === n);
  const toggleIdea = (i: { name: string; trip: string }) =>
    onChange({ ...value, places: chosen(i.name) ? value.places.filter((p) => p.name !== i.name) : [...value.places, { name: i.name, category: 'Activité', source: `Idée · ${i.trip}` }] });
  const addOwn = () => {
    const n = name.trim();
    if (!n) return;
    onChange({ ...value, places: [...value.places, { name: n, category: cat, source: 'Ajouté par vous' }] });
    setName('');
  };
  const remove = (n: string) => onChange({ ...value, places: value.places.filter((p) => p.name !== n) });

  return (
    <>
      <Card>
        <Text style={[type.label, { marginBottom: space.sm }]}>Dépenses sur place</Text>
        <Text style={[type.small, { marginBottom: space.sm }]}>Restaurants, activités, musées : sont-ils déjà dans votre budget ?</Text>
        <Segmented label="Dépenses sur place" value={value.onsiteIncluded ?? 'unknown'}
          options={[{ value: 'yes', label: 'Oui' }, { value: 'no', label: 'Non, à part' }, { value: 'unknown', label: 'Je ne sais pas' }]}
          onChange={(v) => onChange({ ...value, onsiteIncluded: v })} />
      </Card>

      <Card>
        <Text style={[type.label, { marginBottom: space.sm }]}>Lieux de vos idées</Text>
        {ideas.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {ideas.map((i, k) => <Chip key={`${i.name}-${k}`} label={`${i.name} · ${i.trip}`} selected={chosen(i.name)} onPress={() => toggleIdea(i)} />)}
          </View>
        ) : <Text style={type.small}>Rien dans « Mes idées » pour l’instant. Ajoutez vos lieux ci-dessous.</Text>}
      </Card>

      <Card>
        <Text style={[type.label, { marginBottom: space.sm }]}>Ajouter un lieu</Text>
        <Field label="Nom du lieu" value={name} onChangeText={setName} placeholder="Le Marais, Musée d’Orsay…" maxLength={120} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: space.md }}>
          {PLACE_CATEGORIES.map((c) => <Chip key={c} label={c} selected={cat === c} onPress={() => setCat(c)} />)}
        </View>
        <Button label="Ajouter ce lieu" variant="secondary" onPress={addOwn} disabled={!name.trim()} />
      </Card>

      {value.places.length ? (
        <Card>
          <Text style={[type.label, { marginBottom: space.sm }]}>Lieux choisis ({value.places.length})</Text>
          {value.places.map((p) => (
            <Pressable key={p.name} accessibilityRole="button" accessibilityLabel={`Retirer ${p.name}`} onPress={() => remove(p.name)}
              style={{ paddingVertical: space.xs, borderTopWidth: 1, borderTopColor: colors.line }}>
              <Text style={{ fontFamily: fonts.semibold, color: colors.ink }}>{p.name} · {p.category}</Text>
              <Text style={type.small}>{p.source} · toucher pour retirer</Text>
            </Pressable>
          ))}
        </Card>
      ) : null}
    </>
  );
}

// Idées tirées des étapes des voyages visibles par l'utilisateur (RLS) : les plus fréquentes d'abord.
function CommunityIdeas({ onPick }: { onPick: (label: string, code: string) => void }) {
  const [ideas, setIdeas] = useState<{ label: string; code: string; n: number }[]>([]);
  useEffect(() => {
    (async () => {
      const { data } = await supabase.from('trip_stops').select('label, country_code').limit(500);
      const count = new Map<string, { label: string; code: string; n: number }>();
      for (const r of (data ?? []) as { label: string; country_code: string }[]) {
        const key = `${r.label.trim().toLowerCase()}|${r.country_code}`;
        const cur = count.get(key);
        if (cur) cur.n += 1; else count.set(key, { label: r.label.trim(), code: r.country_code, n: 1 });
      }
      setIdeas([...count.values()].sort((a, b) => b.n - a.n).slice(0, 8));
    })();
  }, []);
  if (!ideas.length) return null;
  return (
    <Card>
      <Text style={[type.label, { marginBottom: space.sm }]}>Pas encore d’idée ? Ces destinations sont populaires sur Triply</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {ideas.map((i) => <Chip key={`${i.label}-${i.code}`} label={i.label} onPress={() => onPick(i.label, i.code)} />)}
      </View>
    </Card>
  );
}

// Recherche web (Tavily, via la fonction suggest-destinations) : chaque idée garde sa source et sa date de vérification.
function WebIdeas() {
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [results, setResults] = useState<{ title: string; url: string; domain: string; snippet: string }[]>([]);
  const [checkedAt, setCheckedAt] = useState<string | null>(null);

  async function search() {
    setBusy(true); setErr(null);
    const { data, error } = await supabase.functions.invoke('suggest-destinations', { body: { query } });
    setBusy(false);
    if (error || !data?.results) {
      setErr((data as { error?: string } | null)?.error ?? 'La recherche a échoué. Réessaie plus tard.');
      setResults([]);
      return;
    }
    setResults(data.results);
    setCheckedAt(data.checked_at ?? null);
  }

  return (
    <Card>
      <Text style={[type.label, { marginBottom: space.sm }]}>Chercher une idée sur le web</Text>
      <Field label="Ce que vous cherchez" value={query} onChangeText={setQuery} placeholder="road trip Portugal, city break Japon…" hint="Les résultats viennent d’internet : vérifiez les informations sur la source." />
      <Button label="Chercher" variant="secondary" onPress={search} loading={busy} disabled={query.trim().length < 3} />
      <ErrorText>{err}</ErrorText>
      {results.map((r) => (
        <Pressable key={r.url} accessibilityRole="link" accessibilityLabel={`${r.title}, ${r.domain}`} onPress={() => Linking.openURL(r.url)}
          style={{ paddingVertical: space.sm, borderTopWidth: 1, borderTopColor: colors.line }}>
          <Text style={{ fontFamily: fonts.semibold, fontSize: 15, color: colors.ink }}>{r.title}</Text>
          <Text style={type.small}>{r.domain}{checkedAt ? ` · vérifié le ${new Date(checkedAt).toLocaleDateString('fr-FR')}` : ''}</Text>
          {r.snippet ? <Text style={[type.small, { marginTop: 2 }]}>{r.snippet}</Text> : null}
        </Pressable>
      ))}
    </Card>
  );
}

// Deux parcours : organiser un prochain voyage, ou raconter un voyage réalisé.
// Phase 1 : saisie manuelle des étapes. L'IA (questionnaire, récit vocal) arrive en phase 2.
export default function Create() {
  const { session } = useAuth();
  const router = useRouter();
  const [kind, setKind] = useState<Kind | null>(null);
  const [title, setTitle] = useState('');
  const [stops, setStops] = useState<StopDraft[]>([{ label: '', country: null }]);
  const [pickerFor, setPickerFor] = useState<number | null>(null);
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [visibility, setVisibility] = useState<Visibility>('private');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [dateMode, setDateMode] = useState<'fixed' | 'flex'>('fixed');
  const [flexDays, setFlexDays] = useState('');
  const [flexPeriod, setFlexPeriod] = useState('');
  const [answers, setAnswers] = useState<TripAnswers>(EMPTY_ANSWERS);
  const [wizard, setWizard] = useState<'general' | 'destinations' | 'places' | 'prefs'>('general');
  // Arrivée depuis Explorer avec une destination conseillée : on ouvre « Organiser » avec l'étape déjà remplie.
  const params = useLocalSearchParams<{ dest?: string; cc?: string; rt?: string }>();
  useEffect(() => {
    const rt = params.rt ? ROAD_TRIPS.find((t) => t.key === params.rt) : undefined;
    if (!rt) return;
    setKind('future'); setWizard('general');
    pickRoadTrip(rt);
    router.setParams({ rt: undefined });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.rt]);
  useEffect(() => {
    if (!params.dest || !params.cc) return;
    setKind('future'); setWizard('general');
    setTitle((t) => t || `Voyage à ${params.dest}`);
    pickIdea(String(params.dest), String(params.cc));
    router.setParams({ dest: undefined, cc: undefined });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.dest, params.cc]);

  const setStop = (i: number, patch: Partial<StopDraft>) => setStops((s) => s.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  function validate(generalOnly = false, list: StopDraft[] = stops): string | null {
    if (!title.trim()) return 'Donnez un nom à votre voyage.';
    if (!generalOnly && list.some((s) => s.label.trim() && !s.country)) return 'Précisez le pays de chaque destination, par exemple « Paris, France ».';
    if (dateMode === 'fixed') {
      if ((start && !isDate(start)) || (end && !isDate(end))) return 'Dates invalides.';
      if (start && end && end < start) return 'La date de retour doit suivre la date de départ.';
    } else {
      const n = Number(flexDays);
      if (!Number.isInteger(n) || n < 1 || n > 60) return 'Indiquez un nombre de jours entre 1 et 60.';
    }
    return null;
  }

  async function save() {
    const list = (await resolveStops()).filter((s) => s.label.trim());
    const v = validate(false, list);
    if (v) { setError(v); return; }
    setStops(list);
    setError(null); setSaving(true);
    const me = session!.user.id;
    const { data: trip, error: e1 } = await supabase.from('trips').insert({
      owner_id: me, title: title.trim(), visibility, kind,
      // Le parcours est terminé : c'est un vrai voyage (modifiable ensuite), pas un brouillon.
      status: 'planned',
      start_date: dateMode === 'fixed' ? (start || null) : null,
      end_date: dateMode === 'fixed' ? (end || null) : null,
      date_flexibility: dateMode === 'flex'
        ? `${flexDays} jours${flexPeriod.trim() ? ' — ' + flexPeriod.trim() : ''}`
        : null,
      ...(kind === 'future' ? answersPayload(answers) : {}),
    }).select('id').single();
    if (e1 || !trip) { setSaving(false); setError(e1?.message ?? 'Erreur'); return; }
    // Chaque étape est localisée par Mapbox ; si rien n'est trouvé, elle reste sans position (pas de devinette).
    const geo = await Promise.all(list.map((s) => geocode(s.label.trim(), s.country?.name_fr)));
    const { error: e2 } = list.length ? await supabase.from('trip_stops').insert(
      list.map((s, i) => ({
        trip_id: trip.id, position: i + 1, label: s.label.trim(), country_code: s.country!.code,
        lat: geo[i]?.lat ?? null, lng: geo[i]?.lng ?? null,
        transport_to_next: i < list.length - 1 ? (s.transport ?? null) : null,
      })),
    ) : { error: null };
    let e3 = null;
    if (!e2 && dateMode === 'fixed' && start && end) {
      ({ error: e3 } = await supabase.from('trip_days').insert(daysBetween(start, end).map((date, i) => ({ trip_id: trip.id, day_index: i + 1, date }))));
    }
    // Dates flexibles : on crée quand même les jours, sans date, pour pouvoir ajouter des activités.
    if (!e2 && dateMode === 'flex') {
      ({ error: e3 } = await supabase.from('trip_days').insert(Array.from({ length: Number(flexDays) }, (_, i) => ({ trip_id: trip.id, day_index: i + 1, date: null }))));
    }
    if (e2 || e3) { setSaving(false); await supabase.from('trips').delete().eq('id', trip.id); setError((e2 ?? e3)!.message); return; }
    // Programme proposé par l'IA pour les voyages à venir. Un échec ne bloque pas la création : le bouton reste sur la page du voyage.
    if (kind === 'future') {
      await supabase.functions.invoke('generate-itinerary', { body: { trip_id: trip.id } }).catch(() => null);
    }
    setSaving(false);
    setTitle(''); setStops([{ label: '', country: null }]); setStart(''); setEnd(''); setKind(null);
    setDateMode('fixed'); setFlexDays(''); setFlexPeriod('');
    setAnswers(EMPTY_ANSWERS); setWizard('general');
    router.push(kind === 'future' ? `/trip/${trip.id}?nouveau=1` : `/trip/${trip.id}`);
  }

  // Accepte « Ville, Pays » dans un seul champ : le pays est reconnu dans la liste des pays.
  async function resolveStops(): Promise<StopDraft[]> {
    return Promise.all(stops.map(async (st) => {
      const parts = st.label.split(',').map((p) => p.trim()).filter(Boolean);
      if (st.country || parts.length < 2) return st;
      const { data } = await supabase.from('countries').select('code, name_fr, continent').ilike('name_fr', parts[parts.length - 1]).limit(1).maybeSingle();
      if (!data) return st;
      return { ...st, label: parts.slice(0, -1).join(', '), country: data as Country };
    }));
  }

  // Validation d'une page du parcours « voyage à venir ».
  async function nextPage() {
    if (wizard === 'general') {
      if (!title.trim()) { setError('Donnez un nom à votre voyage.'); return; }
      const v = validate(true);
      if (v) { setError(v); return; }
      setError(null); setWizard('destinations');
    } else if (wizard === 'destinations') {
      const list = await resolveStops();
      setStops(list);
      if (list.some((x) => x.label.trim() && !x.country)) { setError('Précisez le pays de chaque destination, par exemple « Paris, France ».'); return; }
      setError(null); setWizard('places');
    } else if (wizard === 'places') {
      setError(null); setWizard('prefs');
    }
  }

  // Ajoute une idée de la communauté comme première étape (le pays est pris dans la base).
  // Destination choisie dans les idées : remplit l'étape (en road trip, la prochaine étape vide ou une nouvelle).
  const [pickedIdea, setPickedIdea] = useState<string | null>(null);
  async function pickIdea(label: string, code: string) {
    const { data } = await supabase.from('countries').select('code, name_fr, continent').eq('code', code).maybeSingle();
    const stop = { label, country: (data as Country) ?? null };
    setStops((cur) => {
      if (answers.roadTrip !== true) return [stop];
      const empty = cur.findIndex((x) => !x.label.trim());
      return empty >= 0 ? cur.map((x, i) => (i === empty ? { ...x, ...stop } : x)) : [...cur, stop];
    });
    setPickedIdea(`${label}${stop.country ? `, ${stop.country.name_fr}` : ''}`);
    setError(null);
  }

  // Road trip du catalogue : toutes les étapes sont remplies d'un coup, avec le moyen de transport entre elles.
  async function pickRoadTrip(t: RoadTrip) {
    const ds = t.stops.map(destinationByKey).filter((d): d is NonNullable<typeof d> => !!d);
    const codes = [...new Set(ds.map((d) => d.countryCode))];
    const { data } = await supabase.from('countries').select('code, name_fr, continent').in('code', codes);
    const byCode = new Map(((data ?? []) as Country[]).map((c) => [c.code, c]));
    setAnswers((a) => ({ ...a, roadTrip: true }));
    setStops(ds.map((d, i) => ({ label: d.name, country: byCode.get(d.countryCode) ?? null, transport: t.legs[i]?.mode ?? null })));
    setTitle((cur) => cur || `Road trip : ${t.name}`);
    setPickedIdea(`${t.name} (${ds.map((d) => d.name).join(' → ')})`);
    setError(null);
  }

  function setRoadTrip(v: boolean) {
    setAnswers((a) => ({ ...a, roadTrip: v }));
    if (!v) setStops((st) => st.slice(0, 1));
  }

  const DatesBlock = (
    <>
        <Segmented label="Type de dates" value={dateMode}
          options={[{ value: 'fixed', label: 'Dates précises' }, { value: 'flex', label: 'Je suis flexible' }]}
          onChange={setDateMode} />
        <View style={{ marginTop: space.md }} />
        {dateMode === 'fixed' ? (
          <>
            <CalendarField label="Départ" value={start} onChange={(v) => { setStart(v); if (end && v && end < v) setEnd(''); }} />
            <CalendarField label="Retour" value={end} onChange={setEnd} minDate={start || undefined} />
          </>
        ) : (
          <>
            <Field label="Nombre de jours" value={flexDays} onChangeText={(v) => setFlexDays(v.replace(/\D/g, ''))} keyboardType="number-pad" hint="Ex. 10" />
            <Field label="Période possible (facultatif)" value={flexPeriod} onChangeText={setFlexPeriod} hint="Ex. juin 2027, cet été, un week-end" />
          </>
        )}
    </>
  );

  if (kind === 'future') {
    const pageTitle = { general: 'Général', destinations: 'Destinations', places: 'Lieux et budget', prefs: 'Préférences' }[wizard];
    const number = { general: '1', destinations: '2', places: '3', prefs: '4' }[wizard];
    const back = wizard === 'general' ? () => setKind(null)
      : () => setWizard(wizard === 'prefs' ? 'places' : wizard === 'places' ? 'destinations' : 'general');
    return (
      <Screen header={<BackHeader title="Votre voyage" subtitle={`Étape ${number} sur 4 · ${pageTitle}`} onBack={back} />}>
        {wizard === 'general' ? (
          <>
            <Field label="Nom du voyage" value={title} onChangeText={setTitle} placeholder="Week-end à Londres entre amis" />
            <TripQuestionnaire value={answers} onChange={setAnswers} section="general" />
            <Text style={[type.label, { marginBottom: space.sm }]}>Dates</Text>
            {DatesBlock}
            <ErrorText>{error}</ErrorText>
            <Button label="Suivant : destinations" onPress={nextPage} />
          </>
        ) : null}

        {wizard === 'destinations' ? (
          <>
            <Segmented label="Type de voyage" value={answers.roadTrip === true ? 'road' : 'single'}
              options={[{ value: 'single', label: 'Un seul lieu' }, { value: 'road', label: 'Road trip' }]}
              onChange={(v) => setRoadTrip(v === 'road')} />
            <View style={{ marginTop: space.md }} />
            {stops.map((st, i) => (
              <Card key={i} style={{ paddingBottom: space.sm }}>
                <Field label={`Étape ${i + 1} — ville, pays`} value={st.label} onChangeText={(v) => setStop(i, { label: v })} placeholder="Paris, France" />
                <Pressable accessibilityRole="button" accessibilityLabel={`Pays de l’étape ${i + 1} : ${st.country?.name_fr ?? 'non choisi'}`} onPress={() => setPickerFor(i)}
                  style={{ minHeight: HIT, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Ionicons name="flag-outline" size={18} color={st.country ? colors.ink : colors.lagoonDark} />
                  <Text style={{ fontFamily: fonts.semibold, fontSize: 15, color: st.country ? colors.ink : colors.lagoonDark }}>{st.country ? `Pays : ${st.country.name_fr}` : 'Choisir le pays'}</Text>
                </Pressable>
                {answers.roadTrip === true && i < stops.length - 1 ? (
                  <>
                    <Text style={[type.small, { marginTop: space.sm }]}>Comment aller à l’étape suivante ?</Text>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: space.xs }}>
                      {TRANSPORTS.map((t) => (
                        <Chip key={t.value} label={t.label} selected={st.transport === t.value} onPress={() => setStop(i, { transport: t.value })} />
                      ))}
                    </View>
                  </>
                ) : null}
                {stops.length > 1 ? <Button label="Retirer cette étape" variant="ghost" small onPress={() => setStops(stops.filter((_, j) => j !== i))} /> : null}
              </Card>
            ))}
            {answers.roadTrip === true ? (
              <Button label="Ajouter une étape" icon="add" variant="secondary" onPress={() => setStops([...stops, { label: '', country: null }])} />
            ) : null}

            <DestinationAdvisor onPick={(d) => pickIdea(d.name, d.countryCode)} onPickRoadTrip={pickRoadTrip} />
            {pickedIdea ? (
              <Card style={{ backgroundColor: colors.lagoonSoft }}>
                <Text accessibilityLiveRegion="polite" style={{ fontFamily: fonts.semibold, fontSize: 15, color: colors.lagoonInk }}>✓ Destination : {pickedIdea}</Text>
                <Text style={[type.small, { marginTop: 2 }]}>C’est rempli dans les étapes ci-dessus. Vous pouvez passer aux préférences.</Text>
                <Button label="Suivant : préférences" onPress={nextPage} style={{ marginTop: space.sm }} />
              </Card>
            ) : null}
            <CommunityIdeas onPick={pickIdea} />
            <WebIdeas />
            <ErrorText>{error}</ErrorText>
            <Button label="Suivant : préférences" onPress={nextPage} />
          </>
        ) : null}

        {wizard === 'places' ? (
          <>
            <PlacesPage value={answers} onChange={setAnswers} />
            <ErrorText>{error}</ErrorText>
            <Button label="Suivant : préférences" onPress={nextPage} />
          </>
        ) : null}

        {wizard === 'prefs' ? (
          <>
            <Text style={[type.small, { marginBottom: space.md }]}>Vos réponses concernent ce voyage seulement. Vous pouvez en sauter une.</Text>
            <TripQuestionnaire value={answers} onChange={setAnswers} section="prefs" />
            <VisibilityPicker value={visibility} onChange={setVisibility} />
            <ErrorText>{error}</ErrorText>
            <Button label="Enregistrer le voyage" onPress={save} loading={saving} />
          </>
        ) : null}

        <CountryPicker visible={pickerFor !== null} onClose={() => setPickerFor(null)}
          onPick={(c) => { if (pickerFor !== null) setStop(pickerFor, { country: c }); setPickerFor(null); }} />
      </Screen>
    );
  }

  if (!kind) {
    return (
      <Screen>
        <Text accessibilityRole="header" style={type.title}>Créer</Text>
        <Text style={[type.body, { color: colors.muted, marginBottom: space.lg, marginTop: 2 }]}>Un voyage à venir, ou un voyage à raconter ?</Text>
        <PathCard scene="taj" badge="VOYAGE À VENIR" badgeColor={colors.coralInk} title="Organiser mon prochain voyage"
          text="Destination, dates, étapes et un court questionnaire. Vous ajoutez vos activités jour par jour."
          tags={['Questionnaire', 'Amis + favoris', 'Assistant IA']} onPress={() => { setKind('future'); setTitle(''); }} />
        <PathCard scene="venice" badge="VOYAGE RÉALISÉ" badgeColor={colors.lagoonInk} title="Raconter un voyage réalisé"
          text="Gardez la trace de vos étapes. Bientôt : racontez-le à voix haute avec vos photos, l’IA en fera un carnet."
          onPress={() => { setKind('past'); setVisibility('friends'); }} />
      </Screen>
    );
  }

  return (
    <Screen header={<BackHeader title="Voyage réalisé" subtitle="Étapes et dates" onBack={() => setKind(null)} />}>
      <Card style={{ backgroundColor: colors.sunSoft, shadowOpacity: 0, flexDirection: 'row', gap: 10 }}>
        <Ionicons name="sparkles-outline" size={20} color={colors.sunInk} />
        <Text style={[type.small, { flex: 1, color: '#3D2600' }]}>
          Le récit vocal et le tri des photos par l’IA arrivent en phase 2.
        </Text>
      </Card>
      <Field label="Nom du voyage" value={title} onChangeText={setTitle} placeholder="Nos 5 jours à New York" />

      <Text style={[type.label, { marginBottom: space.sm }]}>Destinations</Text>
      {stops.map((s, i) => (
        <Card key={i} style={{ paddingBottom: space.sm }}>
          <Field label={`Étape ${i + 1} — ville, pays`} value={s.label} onChangeText={(v) => setStop(i, { label: v })} placeholder="Paris, France" />
          <Pressable accessibilityRole="button" accessibilityLabel={`Pays de l’étape ${i + 1} : ${s.country?.name_fr ?? 'non choisi'}`} onPress={() => setPickerFor(i)}
            style={{ minHeight: HIT, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Ionicons name="flag-outline" size={18} color={s.country ? colors.ink : colors.lagoonDark} />
            <Text style={{ fontFamily: fonts.semibold, fontSize: 15, color: s.country ? colors.ink : colors.lagoonDark }}>{s.country ? `Pays : ${s.country.name_fr}` : 'Choisir le pays'}</Text>
          </Pressable>
          {stops.length > 1 ? <Button label="Retirer cette étape" variant="ghost" small onPress={() => setStops(stops.filter((_, j) => j !== i))} /> : null}
        </Card>
      ))}
      <Button label="Ajouter une étape (road trip)" icon="add" variant="secondary" onPress={() => setStops([...stops, { label: '', country: null }])} />

      <View style={{ flexDirection: 'row', gap: space.md, marginTop: space.lg }}>
      </View>
      {DatesBlock}
      <VisibilityPicker value={visibility} onChange={setVisibility} />
      <ErrorText>{error}</ErrorText>
      <Button label="Enregistrer le voyage" onPress={save} loading={saving} />
      <Button label="Changer de parcours" variant="ghost" onPress={() => setKind(null)} />

      <CountryPicker visible={pickerFor !== null} onClose={() => setPickerFor(null)}
        onPick={(c) => { if (pickerFor !== null) setStop(pickerFor, { country: c }); setPickerFor(null); }} />
    </Screen>
  );
}
