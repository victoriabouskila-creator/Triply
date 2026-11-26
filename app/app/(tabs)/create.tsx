import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { CountryPicker } from '@/components/CountryPicker';
import { Button, Card, ErrorText, Field, Screen, VisibilityPicker } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { colors, HIT, space, type } from '@/lib/theme';
import type { Country, Visibility } from '@/lib/types';

interface StopDraft { label: string; country: Country | null }

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const isDate = (s: string) => DATE_RE.test(s) && !Number.isNaN(new Date(s + 'T12:00:00').getTime());

function daysBetween(start: string, end: string): string[] {
  const out: string[] = [];
  const d = new Date(start + 'T12:00:00');
  const e = new Date(end + 'T12:00:00');
  while (d <= e && out.length < 60) { out.push(d.toISOString().slice(0, 10)); d.setDate(d.getDate() + 1); }
  return out;
}

// Phase 1 : création manuelle d'un voyage (brouillon), réellement enregistré.
// Phase 2 : ce parcours devient le questionnaire en 8 étapes + génération IA.
export default function Create() {
  const { session } = useAuth();
  const router = useRouter();
  const [title, setTitle] = useState('');
  const [stops, setStops] = useState<StopDraft[]>([{ label: '', country: null }]);
  const [pickerFor, setPickerFor] = useState<number | null>(null);
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [visibility, setVisibility] = useState<Visibility>('private');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const setStop = (i: number, patch: Partial<StopDraft>) =>
    setStops((s) => s.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  function validate(): string | null {
    if (!title.trim()) return 'Donnez un nom à votre voyage.';
    if (stops.some((s) => !s.label.trim() || !s.country)) return 'Chaque étape doit avoir une ville ou région et un pays.';
    if ((start && !isDate(start)) || (end && !isDate(end))) return 'Dates au format AAAA-MM-JJ.';
    if (start && end && end < start) return 'La date de retour doit suivre la date de départ.';
    return null;
  }

  async function save() {
    const v = validate();
    if (v) { setError(v); return; }
    setError(null); setSaving(true);
    const me = session!.user.id;
    const { data: trip, error: e1 } = await supabase.from('trips').insert({
      owner_id: me, title: title.trim(), visibility, status: 'draft',
      start_date: start || null, end_date: end || null,
    }).select('id').single();
    if (e1 || !trip) { setSaving(false); setError(e1?.message ?? 'Erreur'); return; }

    const { error: e2 } = await supabase.from('trip_stops').insert(
      stops.map((s, i) => ({ trip_id: trip.id, position: i + 1, label: s.label.trim(), country_code: s.country!.code })),
    );
    let e3 = null;
    if (!e2 && start && end) {
      ({ error: e3 } = await supabase.from('trip_days').insert(
        daysBetween(start, end).map((date, i) => ({ trip_id: trip.id, day_index: i + 1, date })),
      ));
    }
    setSaving(false);
    if (e2 || e3) {
      await supabase.from('trips').delete().eq('id', trip.id); // pas de voyage à moitié créé
      setError((e2 ?? e3)!.message);
      return;
    }
    setTitle(''); setStops([{ label: '', country: null }]); setStart(''); setEnd('');
    router.push(`/trip/${trip.id}`);
  }

  return (
    <Screen title="Créer un voyage">
      <Card style={{ backgroundColor: colors.chip }}>
        <Text style={type.small}>
          Bientôt : questionnaire personnalisé et itinéraire généré par l’IA. Pour l’instant, créez votre voyage
          et ses étapes ; il est enregistré en brouillon.
        </Text>
      </Card>
      <Field label="Nom du voyage" value={title} onChangeText={setTitle} placeholder="Week-end à Londres entre amies" />

      <Text style={[type.label, { marginBottom: space.sm }]}>Destinations</Text>
      {stops.map((s, i) => (
        <Card key={i}>
          <Field label={`Étape ${i + 1} — ville ou région`} value={s.label} onChangeText={(v) => setStop(i, { label: v })} placeholder="Rome" />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Pays de l’étape ${i + 1} : ${s.country?.name_fr ?? 'non choisi'}`}
            onPress={() => setPickerFor(i)}
            style={{ minHeight: HIT, justifyContent: 'center' }}
          >
            <Text style={[type.body, { color: s.country ? colors.ink : colors.primary }]}>
              {s.country ? `Pays : ${s.country.name_fr}` : 'Choisir le pays'}
            </Text>
          </Pressable>
          {stops.length > 1 ? (
            <Button label="Retirer cette étape" variant="ghost" onPress={() => setStops(stops.filter((_, j) => j !== i))} />
          ) : null}
        </Card>
      ))}
      <Button label="+ Ajouter une étape (road trip)" variant="secondary" onPress={() => setStops([...stops, { label: '', country: null }])} />

      <View style={{ flexDirection: 'row', gap: space.md, marginTop: space.lg }}>
        <View style={{ flex: 1 }}><Field label="Départ" value={start} onChangeText={setStart} placeholder="2027-06-12" keyboardType="numbers-and-punctuation" /></View>
        <View style={{ flex: 1 }}><Field label="Retour" value={end} onChangeText={setEnd} placeholder="2027-06-15" keyboardType="numbers-and-punctuation" /></View>
      </View>

      <VisibilityPicker value={visibility} onChange={setVisibility} />
      <ErrorText>{error}</ErrorText>
      <Button label="Enregistrer le voyage" onPress={save} loading={saving} />

      <CountryPicker
        visible={pickerFor !== null}
        onClose={() => setPickerFor(null)}
        onPick={(c) => { if (pickerFor !== null) setStop(pickerFor, { country: c }); setPickerFor(null); }}
      />
    </Screen>
  );
}
