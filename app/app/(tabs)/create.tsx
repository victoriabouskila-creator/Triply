import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { DestinationAdvisor } from '@/components/DestinationAdvisor';
import { RoadTripPlanner, type PlannedRoadTrip } from '@/components/RoadTripPlanner';
import { destinationByKey, ROAD_TRIPS, type RoadTrip } from '@/lib/destinations';
import { useEffect, useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { MASCOT, MASCOT_NAME } from '@/lib/mascot';
import { CityField } from '@/components/CityField';
import { RaconterRapide } from '@/components/RaconterRapide';
import { TransportPicker, type Transport } from '@/components/TransportPicker';
import { daysBetween } from '@/lib/narrate';
import { CountryPicker } from '@/components/CountryPicker';
import { EMPTY_ANSWERS, TripQuestionnaire, type TripAnswers } from '@/components/TripQuestionnaire';
import { BackHeader } from '@/components/Header';
import { Scene } from '@/components/Scene';
import type { SceneKey } from '@/lib/scenes';
import { CalendarField } from '@/components/CalendarField';
import { Button, Card, Chip, ErrorText, Field, Screen, Segmented, VisibilityPicker } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { colors, fonts, HIT, radius, shadow, space, type } from '@/lib/theme';
import { FUTURE_TRIPS } from '@/lib/features';
import type { Country, Visibility } from '@/lib/types';

interface StopDraft { label: string; country: Country | null; transports?: Transport[] }

type Kind = 'future' | 'past';

const splitList = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean);
const numOrNull = (s: string) => (s.trim() === '' ? null : Number(s));

// Réponses du questionnaire -> colonnes JSON du voyage (propres à ce voyage uniquement).
function answersPayload(a: TripAnswers) {
  return {
    travelers: {
      type: a.travelerType, type_other: a.travelerType === 'other' ? a.travelerTypeOther.trim() || null : null,
      count: Math.max(1, Number(a.count) || 1),
      child_ages: a.childAges.split(',').map((x) => x.trim()).filter((x) => x !== '').map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n < 18),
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
      <Text style={[type.label, { marginBottom: space.sm }]}>Pas encore d’idée ? Ces destinations sont populaires sur FriendTrip</Text>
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
  // Préparation de voyages à venir mise de côté : on raconte directement un voyage réalisé.
  const [kind, setKind] = useState<Kind | null>(FUTURE_TRIPS ? null : 'past');
  const [title, setTitle] = useState('');
  const [stops, setStops] = useState<StopDraft[]>([{ label: '', country: null }]);
  const [pickerFor, setPickerFor] = useState<number | null>(null);
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  // Voyages racontés publics par défaut (choix modifiable) : ils nourrissent le fil « Pour vous ».
  const [visibility, setVisibility] = useState<Visibility>(FUTURE_TRIPS ? 'private' : 'public');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [dateMode, setDateMode] = useState<'fixed' | 'flex'>('fixed');
  const [flexDays, setFlexDays] = useState('');
  const [flexPeriod, setFlexPeriod] = useState('');
  const [answers, setAnswers] = useState<TripAnswers>(EMPTY_ANSWERS);
  const [wizard, setWizard] = useState<'general' | 'destinations' | 'prefs'>('general');
  // Voyage réalisé : par défaut on le raconte (IA), le formulaire reste disponible.
  const [manual, setManual] = useState(false);
  // Arrivée depuis Explorer avec une destination conseillée : on ouvre « Organiser » avec l'étape déjà remplie.
  const params = useLocalSearchParams<{ dest?: string; cc?: string; rt?: string; premier?: string }>();
  const [etapesVues, setEtapesVues] = useState(false);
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
    if (!title.trim() && (kind === 'future' || !stops.some((x) => x.label.trim()))) return 'Donnez un nom à votre voyage.';
    if (!generalOnly && list.some((s) => s.label.trim() && !s.country)) return 'Choisissez chaque ville dans la liste proposée (elle indique son pays).';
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
      owner_id: me, title: title.trim() || `Voyage à ${list[0]?.label.trim() ?? ''}`.trim(), visibility, kind,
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
    // La position des étapes n'est pas enregistrée (conditions Mapbox) : la carte la recherche à l'affichage.
    const { error: e2 } = list.length ? await supabase.from('trip_stops').insert(
      list.map((s, i) => ({
        trip_id: trip.id, position: i + 1, label: s.label.trim(), country_code: s.country!.code,
        transport_to_next: i < list.length - 1 ? (s.transports?.[0] ?? null) : null,
        transports_to_next: i < list.length - 1 && s.transports?.length ? s.transports : null,
      })),
    ) : { error: null };
    let e3 = null;
    if (!e2 && dateMode === 'fixed' && start && end) {
      ({ error: e3 } = await supabase.from('trip_days').insert(daysBetween(start, end).map((date, i) => ({ trip_id: trip.id, day_index: i + 1, date }))));
    }
    // Voyage réalisé sans dates : un premier jour quand même, pour pouvoir y ranger les adresses.
    if (!e2 && kind === 'past' && dateMode === 'fixed' && !(start && end)) {
      ({ error: e3 } = await supabase.from('trip_days').insert({ trip_id: trip.id, day_index: 1, date: null }));
    }
    // Dates flexibles : on crée quand même les jours, sans date, pour pouvoir ajouter des activités.
    if (!e2 && dateMode === 'flex') {
      ({ error: e3 } = await supabase.from('trip_days').insert(Array.from({ length: Number(flexDays) }, (_, i) => ({ trip_id: trip.id, day_index: i + 1, date: null }))));
    }
    if (e2 || e3) { setSaving(false); await supabase.from('trips').delete().eq('id', trip.id); setError((e2 ?? e3)!.message); return; }
    // Voyage à venir : le programme IA démarre sur la page du voyage (?nouveau=1), journée après journée.
    setSaving(false);
    setTitle(''); setStops([{ label: '', country: null }]); setStart(''); setEnd(''); setKind(FUTURE_TRIPS ? null : 'past');
    setDateMode('fixed'); setFlexDays(''); setFlexPeriod('');
    setAnswers(EMPTY_ANSWERS); setWizard('general');
    router.push(kind === 'future' ? `/trip/${trip.id}?nouveau=1` : `/trip/${trip.id}?raconter=1`);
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
      if (list.some((x) => x.label.trim() && !x.country)) { setError('Choisissez chaque ville dans la liste proposée (elle indique son pays).'); return; }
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
    setStops(ds.map((d, i) => ({ label: d.name, country: byCode.get(d.countryCode) ?? null, transports: t.legs[i]?.mode ? [t.legs[i].mode as Transport] : [] })));
    setTitle((cur) => cur || `Road trip : ${t.name}`);
    setPickedIdea(`${t.name} (${ds.map((d) => d.name).join(' → ')})`);
    setError(null);
  }

  // Road trip tracé par l'IA et vérifié sur la carte : on remplit toutes les étapes et les transports.
  async function applyAiRoadTrip(p: PlannedRoadTrip) {
    const codes = [...new Set(p.stops.map((s) => s.country_code))];
    const { data } = await supabase.from('countries').select('code, name_fr, continent').in('code', codes);
    const byCode = new Map(((data ?? []) as Country[]).map((c) => [c.code, c]));
    setAnswers((a) => ({ ...a, roadTrip: true }));
    setStops(p.stops.map((s, i) => ({ label: s.city, country: byCode.get(s.country_code) ?? null, transports: p.legs[i]?.mode ? [p.legs[i].mode as Transport] : [] })));
    setTitle((cur) => cur || p.name);
    setPickedIdea(`${p.name} (${p.stops.map((s) => s.city).join(' → ')})`);
    setError(null);
  }
  // Durée du voyage, pour l'IA des road trips.
  const tripDays = (() => {
    if (dateMode === 'fixed' && start && end) {
      const d = Math.round((Date.parse(end) - Date.parse(start)) / 86400000) + 1;
      if (d > 0 && d < 60) return d;
    }
    return Number(flexDays) > 0 ? Number(flexDays) : 7;
  })();
  const GROUP_LABEL: Record<string, string> = { solo: 'seul·e', couple: 'en couple', friends: 'entre amis', family: 'en famille avec enfants' };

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
    const pageTitle = { general: 'Général', destinations: 'Destinations', prefs: 'Préférences' }[wizard];
    const number = { general: '1', destinations: '2', prefs: '3' }[wizard];
    const back = wizard === 'general' ? () => setKind(null)
      : () => setWizard(wizard === 'prefs' ? 'destinations' : 'general');
    return (
      <Screen header={<BackHeader title="Votre voyage" subtitle={`Étape ${number} sur 3 · ${pageTitle}`} onBack={back} />}>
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
                <CityField label={stops.length > 1 ? `Étape ${i + 1} — ville` : 'Ville'} value={st.label} country={st.country}
                  onChange={(c) => setStop(i, c)} onOtherCountry={() => setPickerFor(i)} />
                {answers.roadTrip === true && i < stops.length - 1 ? (
                  <>
                    <TransportPicker question="Comment aller à l’étape suivante ?" value={st.transports ?? []} onChange={(v) => setStop(i, { transports: v })} />
                  </>
                ) : null}
                {stops.length > 1 ? <Button label="Retirer cette étape" variant="ghost" small onPress={() => setStops(stops.filter((_, j) => j !== i))} /> : null}
              </Card>
            ))}
            {answers.roadTrip === true ? (
              <Button label="Ajouter une étape" icon="add" variant="secondary" onPress={() => setStops([...stops, { label: '', country: null }])} />
            ) : null}

            {answers.roadTrip === true ? (
              <RoadTripPlanner days={tripDays} onUse={applyAiRoadTrip}
                group={answers.travelerType ? GROUP_LABEL[answers.travelerType] ?? answers.travelerTypeOther ?? null : null} />
            ) : null}
            <DestinationAdvisor onPick={(d) => pickIdea(d.name, d.countryCode)} onPickRoadTrip={pickRoadTrip} roadTripOnly={answers.roadTrip === true} />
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
          onPress={() => { setKind('past'); setVisibility('public'); }} />
      </Screen>
    );
  }

  if (!FUTURE_TRIPS && !manual && params.premier === '1' && !etapesVues) return <PremierVoyage onStart={() => setEtapesVues(true)} />;
  if (!FUTURE_TRIPS && !manual) return <RaconterRapide onManual={() => setManual(true)} />;

  return (
    <Screen header={FUTURE_TRIPS ? <BackHeader title="Voyage réalisé" subtitle="Étapes et dates" onBack={() => setKind(null)} /> : undefined}>
      {FUTURE_TRIPS ? null : (
        <>
          <Text accessibilityRole="header" style={type.title}>Raconter un voyage</Text>
          <Text style={[type.body, { color: colors.muted, marginBottom: space.lg, marginTop: 2 }]}>
            Où êtes-vous allé·e, et quand ? Ensuite, vous ajouterez vos hôtels, restaurants et activités jour par jour, avec votre avis.
          </Text>
          <Pressable accessibilityRole="button" onPress={() => setManual(false)} hitSlop={8} style={{ minHeight: 44, justifyContent: 'center', marginTop: -space.md, marginBottom: space.md }}>
            <Text style={{ fontFamily: fonts.semibold, fontSize: 15, color: colors.lagoonDark }}>✨ Plutôt raconter et laisser FriendTrip remplir</Text>
          </Pressable>
        </>
      )}
      <Field label="Nom du voyage" value={title} onChangeText={setTitle} placeholder="Nos 5 jours à New York" />

      <Text style={[type.label, { marginBottom: space.sm }]}>Destinations</Text>
      {stops.map((s, i) => (
        <Card key={i} style={{ paddingBottom: space.sm }}>
          <CityField label={stops.length > 1 ? `Étape ${i + 1} — ville` : 'Ville'} value={s.label} country={s.country}
            onChange={(c) => setStop(i, c)} onOtherCountry={() => setPickerFor(i)} />
          {i < stops.length - 1 ? (
            <>
              <TransportPicker question="Comment êtes-vous allé·e à l’étape suivante ?" value={s.transports ?? []} onChange={(v) => setStop(i, { transports: v })} />
            </>
          ) : null}
          {stops.length > 1 ? <Button label="Retirer cette étape" variant="ghost" small onPress={() => setStops(stops.filter((_, j) => j !== i))} /> : null}
        </Card>
      ))}
      <Button label={stops.length > 1 ? 'Ajouter une autre étape' : 'Ajouter une étape (road trip)'} icon="add" variant="secondary" onPress={() => setStops([...stops, { label: '', country: null }])} />

      <View style={{ flexDirection: 'row', gap: space.md, marginTop: space.lg }}>
      </View>
      {DatesBlock}
      <VisibilityPicker value={visibility} onChange={setVisibility} />
      <Text style={[type.small, { marginTop: -space.xs, marginBottom: space.md }]}>
        {visibility === 'public' ? 'Public : tous les membres pourront voir ce voyage et vos adresses.' : visibility === 'friends' ? 'Amis : seuls vos amis le verront.' : 'Privé : vous seul le verrez.'}
      </Text>
      <ErrorText>{error}</ErrorText>
      <Button label={FUTURE_TRIPS ? 'Enregistrer le voyage' : 'Continuer : ajouter mes adresses'} onPress={save} loading={saving} />
      {FUTURE_TRIPS ? <Button label="Changer de parcours" variant="ghost" onPress={() => setKind(null)} /> : null}

      <CountryPicker visible={pickerFor !== null} onClose={() => setPickerFor(null)}
        onPick={(c) => { if (pickerFor !== null) setStop(pickerFor, { country: c }); setPickerFor(null); }} />
    </Screen>
  );
}

/** Premier voyage : Tripy explique les étapes avant le premier récit (ouvert depuis la visite). */
function PremierVoyage({ onStart }: { onStart: () => void }) {
  const steps: [string, string][] = [
    ['Raconte ton voyage', 'Écris en quelques lignes, ou dicte, comme si tu le racontais à un ami.'],
    ['Ajoute tes photos', 'Je les classe par jour et je retrouve où elles ont été prises.'],
    ['Vérifie les adresses', 'Je propose les lieux proches de tes photos. Ce qui est en orange est à vérifier : tu peux le corriger.'],
  ];
  return (
    <Screen>
      <View style={{ alignItems: 'center', marginTop: space.md }}>
        <Image source={MASCOT.souvenir} style={{ width: 120, height: 120 }} contentFit="contain" accessibilityLabel={MASCOT_NAME} />
        <Text accessibilityRole="header" style={{ fontFamily: fonts.display, fontSize: 22, color: colors.ink, textAlign: 'center', marginTop: space.sm }}>
          Ton premier voyage
        </Text>
        <Text style={[type.small, { textAlign: 'center', marginTop: 4 }]}>Trois étapes, je reste avec toi.</Text>
        <View style={{ backgroundColor: colors.card, borderRadius: radius.lg, padding: space.md, marginTop: space.md, ...shadow }}>
          <Text style={{ fontFamily: fonts.semibold, fontSize: 15, color: colors.ink, textAlign: 'center' }}>
            On te conseille de raconter ton voyage jour par jour, ce sera plus facile !
          </Text>
        </View>
      </View>
      <View style={{ gap: space.md, marginTop: space.lg }}>
        {steps.map(([titre, texte], k) => (
          <Card key={titre}>
            <View style={{ flexDirection: 'row', gap: space.md, alignItems: 'flex-start' }}>
              <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ fontFamily: fonts.bold, color: '#FFFFFF' }}>{k + 1}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[type.label, { fontWeight: '700' }]}>{titre}</Text>
                <Text style={type.small}>{texte}</Text>
              </View>
            </View>
          </Card>
        ))}
      </View>
      <Button label="Commencer mon récit" onPress={onStart} style={{ marginTop: space.lg }} />
    </Screen>
  );
}
