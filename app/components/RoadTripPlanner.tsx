import { useState } from 'react';
import { Text, View } from 'react-native';
import { Button, Card, Chip, ErrorText, Field } from '@/components/ui';
import { LEG_LABEL, type LegMode } from '@/lib/destinations';
import { MAPBOX_TOKEN } from '@/lib/mapbox';
import { supabase } from '@/lib/supabase';
import { colors, fonts, space, type } from '@/lib/theme';

// Road trip sur mesure : l'IA trace l'itinéraire, Mapbox vérifie chaque trajet en voiture
// (aucun trajet plus long que la limite choisie ; sinon étape intermédiaire, train ou avion).
export interface PlannedRoadTrip {
  name: string; pitch: string;
  stops: { city: string; country_code: string; nights: number; why: string }[];
  legs: { mode: LegMode; time: string; checked: boolean; km: number | null }[];
  problems: string[]; missing: string[];
}

export function RoadTripPlanner({ days, group, onUse }: { days: number; group: string | null; onUse: (p: PlannedRoadTrip) => void | Promise<void> }) {
  const [where, setWhere] = useState('');
  const [wishes, setWishes] = useState('');
  const [maxCar, setMaxCar] = useState(4);
  const [plane, setPlane] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [plan, setPlan] = useState<PlannedRoadTrip | null>(null);
  const [used, setUsed] = useState(false);

  async function ask() {
    if (busy) return;
    if (where.trim().length < 2 && wishes.trim().length < 3) { setError('Indiquez au moins un pays ou une région.'); return; }
    setBusy(true); setError(null); setPlan(null); setUsed(false);
    const { data, error: e } = await supabase.functions.invoke('plan-roadtrip', {
      body: { depart: where, envies: wishes, jours: days, groupe: group, voiture_max_heures: maxCar, avion_accepte: plane, mapbox_token: MAPBOX_TOKEN },
    });
    setBusy(false);
    if (e) {
      let msg = 'Le road trip n’a pas pu être préparé. Réessayez plus tard.';
      try { const b = await (e as { context?: { json?: () => Promise<{ error?: string }> } }).context?.json?.(); if (b?.error) msg = b.error; } catch { /* défaut */ }
      setError(msg); return;
    }
    if (data?.error) { setError(data.error); return; }
    setPlan(data as PlannedRoadTrip);
  }

  return (
    <Card>
      <Text style={type.h2}>Road trip sur mesure</Text>
      <Text style={[type.small, { marginTop: 2, marginBottom: space.md }]}>L’IA trace un parcours logique, puis chaque trajet en voiture est vérifié sur la carte.</Text>
      <Field label="Où ?" value={where} onChangeText={setWhere} maxLength={100} placeholder="Ex. : Italie du Sud, Ouest américain, départ de Lyon…" />
      <Field label="Vos envies (facultatif)" value={wishes} onChangeText={setWishes} maxLength={300} placeholder="Plages, petits villages, bonne cuisine…" />
      <Text style={[type.small, { marginBottom: 4 }]}>Route en voiture, au maximum par trajet</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: space.xs }}>
        {[2, 3, 4, 5, 6].map((h) => <Chip key={h} label={`${h} h`} selected={maxCar === h} onPress={() => setMaxCar(h)} />)}
      </View>
      <Text style={[type.small, { marginBottom: 4 }]}>Avion pour les longues distances</Text>
      <View style={{ flexDirection: 'row', marginBottom: space.sm }}>
        <Chip label="D’accord" selected={plane} onPress={() => setPlane(true)} />
        <Chip label="Pas d’avion" selected={!plane} onPress={() => setPlane(false)} />
      </View>
      <Text style={[type.small, { marginBottom: space.sm }]}>Durée prise en compte : {days} jours{group ? ` · ${group}` : ''}.</Text>
      <Button label={busy ? 'L’IA trace le parcours… (20 à 40 s)' : plan ? 'Proposer un autre parcours' : 'Tracer mon road trip'} icon="map-outline" loading={busy} onPress={ask} />
      {error ? <ErrorText>{error}</ErrorText> : null}

      {plan ? (
        <View style={{ marginTop: space.md, paddingTop: space.md, borderTopWidth: 1, borderTopColor: colors.line }}>
          <Text style={{ fontFamily: fonts.display, fontSize: 18, color: colors.ink }}>{plan.name}</Text>
          {plan.pitch ? <Text style={[type.small, { color: colors.ink, marginTop: 2 }]}>{plan.pitch}</Text> : null}
          {plan.stops.map((s, i) => (
            <View key={`${s.city}-${i}`} style={{ marginTop: space.sm }}>
              <Text style={[type.body, { fontFamily: fonts.semibold }]}>{i + 1}. {s.city} <Text style={type.small}>· {s.nights} nuit{s.nights > 1 ? 's' : ''}</Text></Text>
              {s.why ? <Text style={type.small}>{s.why}</Text> : null}
              {plan.legs[i] ? (
                <Text style={[type.small, { marginTop: 4, color: plan.legs[i].checked ? colors.lagoonInk : colors.muted }]}>
                  ↓ {LEG_LABEL[plan.legs[i].mode] ?? plan.legs[i].mode} {plan.legs[i].time}
                  {plan.legs[i].km ? ` · ${plan.legs[i].km} km` : ''}{plan.legs[i].checked ? ' · temps de route calculé' : ' · durée estimée'}
                </Text>
              ) : null}
            </View>
          ))}
          {plan.problems.length || plan.missing.length ? (
            <View style={{ marginTop: space.sm, backgroundColor: colors.sunSoft, borderRadius: 12, padding: space.sm }}>
              <Text style={[type.small, { color: colors.sunInk, fontFamily: fonts.semibold }]}>À vérifier :</Text>
              {[...plan.problems, ...plan.missing.map((m) => `${m} : ville non trouvée sur la carte`)].map((p) => <Text key={p} style={[type.small, { color: colors.sunInk }]}>• {p}</Text>)}
            </View>
          ) : null}
          {used ? (
            <Text accessibilityLiveRegion="polite" style={{ marginTop: space.sm, fontFamily: fonts.bold, color: colors.lagoonInk }}>✓ Étapes remplies ci-dessus</Text>
          ) : (
            <Button label="Utiliser ce road trip" onPress={async () => { await onUse(plan); setUsed(true); }} style={{ marginTop: space.md }} />
          )}
          <Text style={[type.small, { marginTop: space.xs }]}>Temps de route calculés par Mapbox, hors pauses et bouchons. Trains et vols : durées indicatives.</Text>
        </View>
      ) : null}
    </Card>
  );
}
