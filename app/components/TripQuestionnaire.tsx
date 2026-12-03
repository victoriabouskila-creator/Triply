import { useEffect, useState, type ReactNode } from 'react';
import { Text, View } from 'react-native';
import { Button, Card, Chip, Field } from '@/components/ui';
import { listMyBoards } from '@/lib/boards';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { space, type } from '@/lib/theme';

// Réponses du questionnaire, propres à CE voyage (non imposées aux voyages suivants).
export interface TripAnswers {
  travelerType: string | null;
  travelerTypeOther: string;
  count: string;
  childAges: string;
  needs: string;
  budgetAmount: string;
  budgetPer: 'total' | 'person' | null;
  budgetFlexible: boolean | null;
  included: string[];
  interests: string[];
  interestsOther: string;
  pace: 'calm' | 'balanced' | 'intense' | null;
  trending: 'yes' | 'some' | 'no' | 'mix' | 'other' | null;
  trendingOther: string;
  mustDo: string;
  avoid: string;
  restrictions: string;
  friendTripIds: string[];
  roadTrip: boolean | null;
  places: ChosenPlace[];
  onsiteIncluded: 'yes' | 'no' | 'unknown' | null;
}

export interface ChosenPlace { name: string; category: string; source: string }

export const EMPTY_ANSWERS: TripAnswers = {
  travelerType: null, travelerTypeOther: '', count: '', childAges: '', needs: '',
  budgetAmount: '', budgetPer: null, budgetFlexible: null, included: [],
  interests: [], interestsOther: '', pace: null,
  trending: null, trendingOther: '', mustDo: '', avoid: '',
  restrictions: '', friendTripIds: [], roadTrip: null, places: [], onsiteIncluded: null,
};

interface FriendTrip { id: string; title: string; owner_id: string }

// Voyages rangés dans « Mes idées » et ses sous-tableaux : on pioche dedans pour créer le voyage.
function FriendInspiration({ value, onChange }: { value: TripAnswers; onChange: (v: TripAnswers) => void }) {
  const { session } = useAuth();
  const me = session?.user.id;
  const [items, setItems] = useState<{ id: string; title: string; board: string }[]>([]);

  useEffect(() => {
    if (!me) return;
    let active = true;
    (async () => {
      const boards = await listMyBoards(me);
      if (!boards.length) { if (active) setItems([]); return; }
      const names = new Map(boards.map((b) => [b.id, b.name]));
      const { data: links } = await supabase.from('board_items').select('board_id, trip_id').in('board_id', [...names.keys()]);
      const pairs = (links ?? []) as { board_id: string; trip_id: string }[];
      const tripIds = [...new Set(pairs.map((l) => l.trip_id))];
      if (!tripIds.length) { if (active) setItems([]); return; }
      const { data: trips } = await supabase.from('trips').select('id, title').in('id', tripIds).neq('status', 'draft');
      const title = new Map(((trips ?? []) as { id: string; title: string }[]).map((t) => [t.id, t.title]));
      const rows = pairs.filter((l) => title.has(l.trip_id)).map((l) => ({
        id: l.trip_id, title: title.get(l.trip_id)!, board: names.get(l.board_id) ?? '',
      }));
      if (active) setItems(rows);
    })();
    return () => { active = false; };
  }, [me]);

  const toggleTrip = (id: string) =>
    onChange({ ...value, friendTripIds: value.friendTripIds.includes(id) ? value.friendTripIds.filter((x) => x !== id) : [...value.friendTripIds, id] });

  if (!items.length) return <Text style={type.small}>Rien dans « Mes idées » pour l’instant. Touchez ♡ sur un voyage pour le ranger.</Text>;

  return (
    <View style={{ gap: 8 }}>
      {items.map((t, i) => (
        <Chip key={`${t.id}-${i}`} label={`${t.title} · ${t.board}`}
          selected={value.friendTripIds.includes(t.id)} onPress={() => toggleTrip(t.id)} />
      ))}
    </View>
  );
}

const TRAVELERS = [
  { value: 'solo', label: 'Seul·e' },
  { value: 'couple', label: 'En couple' },
  { value: 'friends', label: 'Entre amis' },
  { value: 'family', label: 'En famille' },
  { value: 'other', label: 'Autre' },
];
const INCLUDED = [
  { value: 'transport', label: 'Transport' },
  { value: 'lodging', label: 'Hébergement' },
];
const INTERESTS = [
  'Culture et monuments', 'Nature', 'Gastronomie', 'Brunchs et cafés', 'Shopping', 'Vie nocturne',
  'Détente', 'Sport', 'Aventure', 'Activités familiales', 'Expériences authentiques',
  'Lieux tendance', 'Activités originales', 'Luxe', 'Petits budgets',
];
const PACES = [
  { value: 'calm', label: 'Tranquille' },
  { value: 'balanced', label: 'Équilibré' },
  { value: 'intense', label: 'Intense' },
];
const TRENDING = [
  { value: 'yes', label: 'Oui' },
  { value: 'some', label: 'Quelques incontournables' },
  { value: 'no', label: 'Non' },
  { value: 'mix', label: 'Un mélange' },
  { value: 'other', label: 'Autre' },
];

function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={{ marginBottom: space.lg }}>
      <Text style={[type.label, { marginBottom: space.sm }]}>{label}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{children}</View>
    </View>
  );
}

// Questionnaire unique, en un seul écran, pour ne pas multiplier les étapes.
export function TripQuestionnaire({ value, onChange, section = 'all' }: { value: TripAnswers; onChange: (v: TripAnswers) => void; section?: 'general' | 'prefs' | 'all' }) {
  const show = (s: 'general' | 'prefs') => section === 'all' || section === s;
  const set = (patch: Partial<TripAnswers>) => onChange({ ...value, ...patch });
  const isFamily = value.travelerType === 'family';

  function toggle(list: string[], item: string): string[] {
    return list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
  }

  return (
    <>
      {show('general') && (<Card>
        <Group label="Qui voyage ?">
          {TRAVELERS.map((o) => (
            <Chip key={o.value} label={o.label} selected={value.travelerType === o.value}
              onPress={() => set({
                travelerType: o.value,
                // Seul·e = 1, en couple = 2 ; sinon on laisse saisir le nombre.
                count: o.value === 'solo' ? '1' : o.value === 'couple' ? '2' : (value.travelerType === 'solo' || value.travelerType === 'couple' ? '' : value.count),
                childAges: o.value === 'family' ? value.childAges : '',
              })} />
          ))}
        </Group>
        {value.travelerType === 'other' ? (
          <Field label="Précisez" value={value.travelerTypeOther} onChangeText={(v) => set({ travelerTypeOther: v })} />
        ) : null}
        {value.travelerType === 'solo' || value.travelerType === 'couple' ? (
          <Text style={[type.small, { marginBottom: space.md }]}>{value.travelerType === 'solo' ? '1 voyageur' : '2 voyageurs'}</Text>
        ) : value.travelerType ? (
          <Field label="Nombre de voyageurs" value={value.count} placeholder={isFamily ? 'Ex. : 4 (adultes et enfants)' : 'Ex. : 4'} maxLength={2}
            onChangeText={(v) => set({ count: v.replace(/\D/g, '') })} keyboardType="number-pad" />
        ) : null}
        {isFamily ? <ChildAges value={value.childAges} onChange={(v) => set({ childAges: v })} /> : null}
        <Field label="Besoins particuliers (facultatif)" hint="Accessibilité, régime, rythme de sommeil…" value={value.needs} onChangeText={(v) => set({ needs: v })} />
      </Card>)}

      {show('general') && (<Card>
        <Group label="Budget">
          {[{ v: 'total', l: 'Total' }, { v: 'person', l: 'Par personne' }].map((o) => (
            <Chip key={o.v} label={o.l} selected={value.budgetPer === o.v} onPress={() => set({ budgetPer: o.v as 'total' | 'person' })} />
          ))}
        </Group>
        <Field label="Montant en euros (facultatif)" value={value.budgetAmount} onChangeText={(v) => set({ budgetAmount: v.replace(/[^\d]/g, '') })} keyboardType="number-pad" />
        <Group label="Budget fixe ou flexible ?">
          <Chip label="Fixe" selected={value.budgetFlexible === false} onPress={() => set({ budgetFlexible: false })} />
          <Chip label="Flexible" selected={value.budgetFlexible === true} onPress={() => set({ budgetFlexible: true })} />
        </Group>
        <Group label="Déjà inclus dans le budget ?">
          {INCLUDED.map((o) => (
            <Chip key={o.value} label={o.label} selected={value.included.includes(o.value)} onPress={() => set({ included: toggle(value.included, o.value) })} />
          ))}
        </Group>
      </Card>)}

      {show('prefs') && (<Card>
        <Group label="Préférences (plusieurs choix possibles)">
          {INTERESTS.map((i) => (
            <Chip key={i} label={i} selected={value.interests.includes(i)} onPress={() => set({ interests: toggle(value.interests, i) })} />
          ))}
          <Chip label="Autre" selected={value.interests.includes('Autre')} onPress={() => set({ interests: toggle(value.interests, 'Autre') })} />
        </Group>
        {value.interests.includes('Autre') ? (
          <Field label="Précisez" value={value.interestsOther} onChangeText={(v) => set({ interestsOther: v })} />
        ) : null}
        <Group label="Rythme souhaité">
          {PACES.map((o) => (
            <Chip key={o.value} label={o.label} selected={value.pace === o.value} onPress={() => set({ pace: o.value as TripAnswers['pace'] })} />
          ))}
        </Group>
        <Group label="Souhaitez-vous découvrir les endroits tendance sur les réseaux sociaux ?">
          {TRENDING.map((o) => (
            <Chip key={o.value} label={o.label} selected={value.trending === o.value} onPress={() => set({ trending: o.value as TripAnswers['trending'] })} />
          ))}
        </Group>
        {value.trending === 'other' ? (
          <Field label="Précisez" value={value.trendingOther} onChangeText={(v) => set({ trendingOther: v })} />
        ) : null}
      </Card>)}

      {show('prefs') && (<Card>
        <Field label="Y a-t-il quelque chose que vous souhaitez absolument faire pendant ce voyage ?" hint="Plusieurs souhaits possibles, séparés par des virgules"
          value={value.mustDo} onChangeText={(v) => set({ mustDo: v })} multiline />
        <Field label="Des activités à éviter ?" value={value.avoid} onChangeText={(v) => set({ avoid: v })} />
      </Card>)}

      {show('prefs') && (<Card>
        <Field label="Restrictions (facultatif)" hint="Quartier ou type d’hôtel, régime alimentaire, lieux à éviter…"
          value={value.restrictions} onChangeText={(v) => set({ restrictions: v })} multiline />
      </Card>)}

      {show('prefs') && (<Card>
        <Text style={[type.label, { marginBottom: space.sm }]}>Inspirez-vous de vos idées (voyages rangés dans Mes idées)</Text>
        <FriendInspiration value={value} onChange={onChange} />
      </Card>)}
    </>
  );
}

// Âge des enfants : une ligne par enfant. Gardé sous la forme « 4,9 » (une virgule entre les âges).
function ChildAges({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const ages = value === '' ? [] : value.split(',').map((x) => x.trim());
  const save = (list: string[]) => onChange(list.length ? (list.join(',') || ' ') : '');
  return (
    <View style={{ marginBottom: space.md }}>
      <Text style={[type.label, { marginBottom: space.xs }]}>Âge des enfants (facultatif)</Text>
      {ages.map((a, i) => (
        <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
          <View style={{ flex: 1 }}>
            <Field label={`Enfant ${i + 1}`} value={a} placeholder="Âge en années (0 pour un bébé)" maxLength={2} keyboardType="number-pad"
              onChangeText={(v) => save(ages.map((x, j) => (j === i ? v.replace(/\D/g, '') : x)))} />
          </View>
          <Button label="Retirer" variant="ghost" small onPress={() => save(ages.filter((_, j) => j !== i))} />
        </View>
      ))}
      <Button label={ages.length ? 'Ajouter un autre enfant' : 'Ajouter un enfant'} icon="add" variant="secondary" small
        style={{ alignSelf: 'flex-start' }} onPress={() => save([...ages, ''])} />
    </View>
  );
}
