import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Text } from 'react-native';
import { DraftBanner } from '@/components/DraftBanner';
import { BackHeader } from '@/components/Header';
import { PlacesReview } from '@/components/PlacesReview';
import { StoryBox } from '@/components/StoryBox';
import { Button, ErrorText, Screen } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { checkGoogle, clearDraft, functionError, loadDraft, saveDraft, savePlaces, strip, type Found } from '@/lib/narrate';
import { supabase } from '@/lib/supabase';
import { space, type } from '@/lib/theme';

// « Racontez votre voyage à l'IA » pour un voyage déjà créé : la personne écrit ou dicte, l'IA relève les lieux cités
// avec son avis ; on relit la liste, on décoche ce qui est faux, puis tout est ajouté jour par jour.
// Le récit et la liste sont gardés sur l'appareil tant qu'ils ne sont pas enregistrés.

interface Stop { id: string; label: string; country_code: string | null; position: number }
interface Day { id: string; day_index: number; stop_id: string | null }

export default function RaconterIA() {
  const { trip: tripId } = useLocalSearchParams<{ trip: string }>();
  const router = useRouter();
  const { session } = useAuth();
  const me = session?.user.id;
  const draftKey = me && tripId ? `triply:recit:${me}:${tripId}` : null;

  const [stops, setStops] = useState<Stop[]>([]);
  const [days, setDays] = useState<Day[]>([]);
  const [text, setText] = useState('');
  const [items, setItems] = useState<Found[] | null>(null);
  const [busy, setBusy] = useState<'ai' | 'save' | null>(null);
  const [progress, setProgress] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [restored, setRestored] = useState<string | null>(null);
  const ready = useRef(false);

  useEffect(() => {
    if (!tripId) return;
    Promise.all([
      supabase.from('trip_stops').select('id, label, country_code, position').eq('trip_id', tripId).order('position'),
      supabase.from('trip_days').select('id, day_index, stop_id').eq('trip_id', tripId).order('day_index'),
    ]).then(([s, d]) => { setStops((s.data ?? []) as Stop[]); setDays((d.data ?? []) as Day[]); });
  }, [tripId]);

  // Reprise du brouillon, puis sauvegarde à chaque changement.
  useEffect(() => {
    if (!draftKey) return;
    loadDraft<{ text: string; items: Found[] | null }>(draftKey).then((d) => {
      if (d && (d.text?.trim() || d.items?.length)) { setText(d.text ?? ''); setItems(d.items ?? null); setRestored(d.savedAt); }
      ready.current = true;
    });
  }, [draftKey]);
  useEffect(() => {
    if (!draftKey || !ready.current) return;
    const t = setTimeout(() => { if (text.trim() || items?.length) saveDraft(draftKey, { text, items }); }, 600);
    return () => clearTimeout(t);
  }, [draftKey, text, items]);

  async function analyse() {
    if (text.trim().length < 20) { setError('Racontez un peu plus votre voyage (quelques phrases).'); return; }
    setBusy('ai'); setError(null);
    const { data, error: e } = await supabase.functions.invoke('raconter-voyage', { body: { trip_id: tripId, text } });
    setBusy(null);
    const msg = await functionError(e, data);
    if (msg) { setError(msg); return; }
    const list = ((data?.places ?? []) as Omit<Found, 'keep'>[]).map((p) => ({ ...p, keep: true }));
    if (!list.length) { setError('Aucun lieu précis trouvé dans votre récit. Citez les noms : hôtel, restaurants, visites…'); return; }
    setItems(list);
    checkGoogle(list, (f) => stopFor(f), (i, g) => setItems((l) => l && l.map((x, j) => (j === i ? { ...x, g } : x))));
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
  const stopFor = (f: Found) => stops.find((s) => s.id === dayFor(f)?.stop_id) ?? stops[0];

  async function saveAll() {
    if (!me || !tripId || !items) return;
    if (!items.some((x) => x.keep)) { setError('Cochez au moins une adresse.'); return; }
    setBusy('save'); setError(null);
    try {
      const r = await savePlaces({
        me, tripId, items, onProgress: setProgress,
        dayOf: (f) => { const d = dayFor(f); return d ? { id: d.id, stop: stopFor(f) } : undefined; },
      });
      if (draftKey) await clearDraft(draftKey);
      setBusy(null);
      router.replace({ pathname: '/trip/[id]', params: { id: tripId, jour: r.firstDay ?? '', ajoutees: String(r.added) } });
    } catch (e) {
      setBusy(null);
      setError(e instanceof Error ? e.message : 'Enregistrement impossible.');
    }
  }

  function startOver() {
    setText(''); setItems(null); setRestored(null); setError(null);
    if (draftKey) clearDraft(draftKey);
  }

  const set = (i: number, patch: Partial<Found>) => setItems((l) => l && l.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const kept = items?.filter((x) => x.keep).length ?? 0;

  return (
    <Screen header={<BackHeader title="Raconter à l’IA" fallback={`/trip/${tripId}`} />}>
      {restored ? <DraftBanner when={restored} onReset={startOver} /> : null}
      {!items ? (
        <>
          <Text style={[type.body, { marginBottom: space.md }]}>
            Racontez votre voyage comme à un ami : où vous avez dormi, mangé, ce que vous avez visité, ce que vous avez aimé ou moins aimé.
            L’IA relève les lieux que vous citez, vous vérifiez, puis tout s’ajoute jour par jour.
          </Text>
          <StoryBox value={text} onChange={setText} />
          {error ? <ErrorText>{error}</ErrorText> : null}
          <Button label={busy === 'ai' ? 'L’IA lit votre récit…' : 'Trouver mes adresses'} icon="sparkles-outline" loading={busy === 'ai'} onPress={analyse} />
          <Text style={[type.small, { marginTop: space.sm }]}>L’IA n’ajoute aucun lieu que vous n’avez pas cité. Votre récit est gardé sur cet appareil tant que vous n’avez pas validé.</Text>
        </>
      ) : (
        <>
          <Text style={[type.body, { marginBottom: space.md }]}>
            {items.length} adresse{items.length > 1 ? 's' : ''} trouvée{items.length > 1 ? 's' : ''}. Décochez celles qui sont fausses, changez le jour si besoin.
            Vous pourrez ensuite ajouter à la main celles qui manquent.
          </Text>
          <PlacesReview items={items} set={set}
            days={days.map((d) => ({ index: d.day_index, short: `Jour ${d.day_index}`, label: `Jour ${d.day_index}` }))}
            dayIndexOf={(f) => dayFor(f)?.day_index} stopOf={stopFor} />
          {error ? <ErrorText>{error}</ErrorText> : null}
          {busy === 'save' ? <Text style={[type.small, { marginBottom: space.sm }]}>{progress}</Text> : null}
          <Button label={busy === 'save' ? 'Ajout en cours…' : `Ajouter ${kept} adresse${kept > 1 ? 's' : ''}`} loading={busy === 'save'} onPress={saveAll} />
          <Button label="Modifier mon récit" variant="ghost" onPress={() => { setItems(null); setError(null); }} disabled={!!busy} />
        </>
      )}
    </Screen>
  );
}
