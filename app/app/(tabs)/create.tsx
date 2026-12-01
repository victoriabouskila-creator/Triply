import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { CountryPicker } from '@/components/CountryPicker';
import { EMPTY_ANSWERS, TripQuestionnaire, type TripAnswers } from '@/components/TripQuestionnaire';
import { BackHeader } from '@/components/Header';
import { Scene } from '@/components/Scene';
import type { SceneKey } from '@/lib/scenes';
import { CalendarField } from '@/components/CalendarField';
import { geocode } from '@/lib/mapbox';
import { Button, Card, ErrorText, Field, Screen, Segmented, VisibilityPicker } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { colors, fonts, HIT, radius, shadow, space, type } from '@/lib/theme';
import type { Country, Visibility } from '@/lib/types';

interface StopDraft { label: string; country: Country | null }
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
        food_activities: a.included.includes('food_activities'),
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
      <Scene scene={scene} height={210}>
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
  const [step, setStep] = useState<'form' | 'questions'>('form');

  const setStop = (i: number, patch: Partial<StopDraft>) => setStops((s) => s.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  function validate(): string | null {
    if (!title.trim()) return 'Donnez un nom à votre voyage.';
    if (stops.some((s) => !s.label.trim() || !s.country)) return 'Chaque étape doit avoir une ville ou région et un pays.';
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
    const v = validate();
    if (v) { setError(v); return; }
    setError(null); setSaving(true);
    const me = session!.user.id;
    const { data: trip, error: e1 } = await supabase.from('trips').insert({
      owner_id: me, title: title.trim(), visibility, kind,
      status: kind === 'past' ? 'planned' : 'draft',
      start_date: dateMode === 'fixed' ? (start || null) : null,
      end_date: dateMode === 'fixed' ? (end || null) : null,
      date_flexibility: dateMode === 'flex'
        ? `${flexDays} jours${flexPeriod.trim() ? ' — ' + flexPeriod.trim() : ''}`
        : null,
      ...(kind === 'future' ? answersPayload(answers) : {}),
    }).select('id').single();
    if (e1 || !trip) { setSaving(false); setError(e1?.message ?? 'Erreur'); return; }
    // Chaque étape est localisée par Mapbox ; si rien n'est trouvé, elle reste sans position (pas de devinette).
    const geo = await Promise.all(stops.map((s) => geocode(s.label.trim(), s.country?.name_fr)));
    const { error: e2 } = await supabase.from('trip_stops').insert(
      stops.map((s, i) => ({
        trip_id: trip.id, position: i + 1, label: s.label.trim(), country_code: s.country!.code,
        lat: geo[i]?.lat ?? null, lng: geo[i]?.lng ?? null,
      })),
    );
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
    setAnswers(EMPTY_ANSWERS); setStep('form');
    router.push(`/trip/${trip.id}`);
  }

  // Passe au questionnaire après les infos de base (même validation).
  function next() {
    const v = validate();
    if (v) { setError(v); return; }
    setError(null);
    setStep('questions');
  }

  if (kind === 'future' && step === 'questions') {
    return (
      <Screen header={<BackHeader title="Votre voyage" subtitle="Quelques questions, rapides" onBack={() => setStep('form')} />}>
        <Text style={[type.small, { marginBottom: space.md }]}>Vos réponses concernent ce voyage seulement. Vous pouvez en sauter une.</Text>
        <TripQuestionnaire value={answers} onChange={setAnswers} />
        <ErrorText>{error}</ErrorText>
        <Button label="Enregistrer le voyage" onPress={save} loading={saving} />
        <Button label="Retour aux étapes" variant="ghost" onPress={() => setStep('form')} />
      </Screen>
    );
  }

  if (!kind) {
    return (
      <Screen>
        <Text accessibilityRole="header" style={type.title}>Créer</Text>
        <Text style={[type.body, { color: colors.muted, marginBottom: space.lg, marginTop: 2 }]}>Un voyage à venir, ou un voyage à raconter ?</Text>
        <PathCard scene="greece" badge="VOYAGE À VENIR" badgeColor={colors.coralInk} title="Organiser mon prochain voyage"
          text="Destination, dates, étapes et un court questionnaire. Vous ajoutez vos activités jour par jour."
          tags={['Questionnaire', 'Amis + favoris', 'Assistant IA']} onPress={() => { setKind('future'); setTitle(''); }} />
        <PathCard scene="rio" badge="VOYAGE RÉALISÉ" badgeColor={colors.lagoonInk} title="Raconter un voyage réalisé"
          text="Gardez la trace de vos étapes. Bientôt : racontez-le à voix haute avec vos photos, l’IA en fera un carnet."
          onPress={() => { setKind('past'); setVisibility('friends'); }} />
      </Screen>
    );
  }

  return (
    <Screen header={<BackHeader title={kind === 'future' ? 'Prochain voyage' : 'Voyage réalisé'} subtitle="Étapes et dates" onBack={() => setKind(null)} />}>
      <Card style={{ backgroundColor: colors.sunSoft, shadowOpacity: 0, flexDirection: 'row', gap: 10 }}>
        <Ionicons name="sparkles-outline" size={20} color={colors.sunInk} />
        <Text style={[type.small, { flex: 1, color: '#3D2600' }]}>
          {kind === 'future' ? 'L’assistant IA complétera ce voyage en phase 2. Pour l’instant, il est enregistré en brouillon.' : 'Le récit vocal et le tri des photos par l’IA arrivent en phase 2.'}
        </Text>
      </Card>
      <Field label="Nom du voyage" value={title} onChangeText={setTitle} placeholder={kind === 'future' ? 'Week-end à Londres entre amis' : 'Nos 5 jours à New York'} />

      <Text style={[type.label, { marginBottom: space.sm }]}>Destinations</Text>
      {stops.map((s, i) => (
        <Card key={i} style={{ paddingBottom: space.sm }}>
          <Field label={`Étape ${i + 1} — ville ou région`} value={s.label} onChangeText={(v) => setStop(i, { label: v })} placeholder="Rome" />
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
      <VisibilityPicker value={visibility} onChange={setVisibility} />
      <ErrorText>{error}</ErrorText>
      {kind === 'future' ? (
        <Button label="Continuer vers le questionnaire" onPress={next} />
      ) : (
        <Button label="Enregistrer le voyage" onPress={save} loading={saving} />
      )}
      <Button label="Changer de parcours" variant="ghost" onPress={() => setKind(null)} />

      <CountryPicker visible={pickerFor !== null} onClose={() => setPickerFor(null)}
        onPick={(c) => { if (pickerFor !== null) setStop(pickerFor, { country: c }); setPickerFor(null); }} />
    </Screen>
  );
}
