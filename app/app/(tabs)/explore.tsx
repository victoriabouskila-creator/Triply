import { Link, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { useCountries } from '@/components/CountryPicker';
import { DestinationAdvisor } from '@/components/DestinationAdvisor';
import { FUTURE_TRIPS } from '@/lib/features';
import { categoryOf, mapsUrl, verdictOf } from '@/lib/addresses';
import { TRIP_SELECT, TripCard } from '@/components/TripCard';
import { Avatar, Button, Chip, EmptyState, Field, Screen, Stars } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { estimateFor, fmtEur, nightsBetween, perPersonEur as pricePerPerson, type RecPrice } from '@/lib/pricing';
import { t } from '@/lib/i18n';
import { supabase } from '@/lib/supabase';
import { colors, fonts, HIT, space, type } from '@/lib/theme';
import type { Continent, Profile, Trip } from '@/lib/types';

// Voyages affichés dans Explorer : le même select que partout, plus les voyageurs (type de groupe).
const EXPLORE_SELECT = `${TRIP_SELECT}, travelers, budget`;

const CONTINENTS: Continent[] = ['europe', 'asia', 'africa', 'north_america', 'south_america', 'oceania', 'antarctica'];
// Budget par personne (en euros), calculé à partir du budget saisi à la création du voyage.
const BUDGETS: { value: 'budget' | 'moyen' | 'confort'; label: string }[] = [
  { value: 'budget', label: 'Petit budget' },
  { value: 'moyen', label: 'Budget moyen' },
  { value: 'confort', label: 'Confort' },
];
const GROUP_TYPES: { value: string; label: string }[] = [
  { value: 'solo', label: 'Seul·e' },
  { value: 'couple', label: 'En couple' },
  { value: 'friends', label: 'Entre amis' },
  { value: 'family', label: 'En famille' },
  { value: 'other', label: 'Autre' },
];

interface FriendAddress {
  id: string;
  comment: string | null;
  created_at: string;
  author: { id: string; display_name: string; avatar_path: string | null } | null;
  place: { id: string; name: string; address: string | null; category: string | null; verified_at: string | null; provider: string | null; external_id: string | null } | null;
  category: string | null; verdict: string | null; rating: number | null;
  source: { id: string; title: string } | null;
  price: RecPrice | null;
}

// Explorer : recherche de voyageurs et de voyages, filtres (continent, type de groupe), et « Les adresses de mes amis ».
// La RLS ne renvoie que ce à quoi l'utilisateur a droit ; les filtres ne sont qu'un affichage.
// Sections « au repos » (sans recherche) : masquées pour une page sobre, seule la recherche reste.
const SHOW_IDLE = false;

export default function Explore() {
  const { session } = useAuth();
  const me = session?.user.id;
  const router = useRouter();
  const countries = useCountries();
  const [q, setQ] = useState('');
  const [people, setPeople] = useState<Profile[]>([]);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [friendTrips, setFriendTrips] = useState<Trip[]>([]);
  const [addresses, setAddresses] = useState<FriendAddress[]>([]);
  const [continent, setContinent] = useState<Continent | null>(null);
  const [groupType, setGroupType] = useState<string | null>(null);
  const [budgetTier, setBudgetTier] = useState<'budget' | 'moyen' | 'confort' | null>(null);
  const [category, setCategory] = useState<string | null>(null);
  // « Ajouter à mon voyage » : adresse choisie, mes voyages, message et état d'envoi.
  const [pickFor, setPickFor] = useState<string | null>(null);
  const [myTrips, setMyTrips] = useState<{ id: string; title: string; start_date: string | null; end_date: string | null; travelers: { count?: number } | null }[]>([]);
  const [addMsg, setAddMsg] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  // Ouvre la liste de mes voyages pour une adresse recommandée.
  async function openPick(addressId: string) {
    setAddMsg(null);
    setPickFor(addressId === pickFor ? null : addressId);
    if (!me || addressId === pickFor) return;
    const { data } = await supabase.from('trips').select('id, title, start_date, end_date, travelers').eq('owner_id', me).order('created_at', { ascending: false }).limit(50);
    setMyTrips((data ?? []) as typeof myTrips);
  }

  // Copie le lieu recommandé dans le premier jour du voyage choisi (matin), en gardant la provenance.
  async function addToTrip(a: FriendAddress, tripId: string) {
    if (!a.place) return;
    setAdding(true);
    setAddMsg(null);
    const { data: dup } = await supabase.from('activities').select('id').eq('trip_id', tripId).eq('recommendation_id', a.id).limit(1);
    if (dup?.length) { setAddMsg('Déjà ajouté à ce voyage.'); setAdding(false); return; }
    const { data: days, error: de } = await supabase.from('trip_days').select('id').eq('trip_id', tripId).order('day_index').limit(1);
    if (de) { setAddMsg(de.message); setAdding(false); return; }
    if (!days?.length) { setAddMsg('Ce voyage n’a pas encore de jour : ouvrez-le, ajoutez un jour, puis réessayez.'); setAdding(false); return; }
    const dayId = days[0].id as string;
    const { count } = await supabase.from('activities').select('id', { count: 'exact', head: true }).eq('day_id', dayId);
    const { error } = await supabase.from('activities').insert({
      trip_id: tripId, day_id: dayId, slot: 'morning', position: (count ?? 0) + 1,
      title: a.place.name, origin: 'friend', recommendation_id: a.id, place_id: a.place.id,
      notes: `Recommandé par ${a.author?.display_name ?? 'un ami'}`,
    });
    setAdding(false);
    if (error) { setAddMsg(error.message); return; }
    setPickFor(null);
    setAddMsg('Ajouté au voyage (premier jour, matin). Vous pouvez le déplacer depuis le voyage.');
  }

  const continentByCode = useMemo(() => new Map(countries.map((c) => [c.code, c.continent])), [countries]);

  // Continents d'un voyage, calculés à partir de ses étapes.
  const continentsOf = (tr: Trip) => new Set((tr.trip_stops ?? []).map((s) => continentByCode.get(s.country_code)).filter(Boolean) as Continent[]);

  // Budget par personne : montant saisi, divisé par le nombre de voyageurs si le budget est « total ».
  function perPersonEur(tr: Trip): number | null {
    const b = (tr as Trip & { budget?: { amount?: number | null; per?: string | null } | null }).budget;
    const amount = b?.amount;
    if (typeof amount !== 'number' || amount <= 0) return null;
    if (b?.per === 'person') return amount;
    const count = (tr as Trip & { travelers?: { count?: number } | null }).travelers?.count ?? 1;
    return amount / Math.max(1, count);
  }
  function tierOf(value: number): 'budget' | 'moyen' | 'confort' {
    if (value < 1000) return 'budget';
    if (value < 3000) return 'moyen';
    return 'confort';
  }

  function keepTrip(tr: Trip) {
    if (continent && !continentsOf(tr).has(continent)) return false;
    if (groupType && (tr as Trip & { travelers?: { type?: string } }).travelers?.type !== groupType) return false;
    if (budgetTier) {
      const pp = perPersonEur(tr);
      if (pp === null || tierOf(pp) !== budgetTier) return false;
    }
    return true;
  }

  useEffect(() => {
    if (!me) return;
    let active = true;
    (async () => {
      const { data: rows } = await supabase.from('friendships').select('requester_id, addressee_id')
        .eq('status', 'accepted').or(`requester_id.eq.${me},addressee_id.eq.${me}`);
      const friendIds = ((rows ?? []) as { requester_id: string; addressee_id: string }[])
        .map((r) => (r.requester_id === me ? r.addressee_id : r.requester_id));
      if (!friendIds.length) { if (active) { setFriendTrips([]); setAddresses([]); } return; }
      const [tr, ad] = await Promise.all([
        supabase.from('trips').select(EXPLORE_SELECT).in('owner_id', friendIds).neq('status', 'draft').order('updated_at', { ascending: false }).limit(30),
        supabase.from('recommendations')
          .select('id, comment, created_at, author:profiles!recommendations_author_id_fkey(id, display_name, avatar_path), place:places!recommendations_place_id_fkey(id, name, address, category, verified_at, provider, external_id), source:trips!recommendations_source_trip_id_fkey(id, title), price, category, verdict, rating')
          .in('author_id', friendIds).order('created_at', { ascending: false }).limit(60),
      ]);
      if (!active) return;
      setFriendTrips((tr.data as unknown as Trip[]) ?? []);
      setAddresses((ad.data as unknown as FriendAddress[]) ?? []);
    })();
    return () => { active = false; };
  }, [me]);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) { setPeople([]); setTrips([]); return; }
    const h = setTimeout(async () => {
      const like = `%${term.replace(/[%_]/g, '')}%`;
      const [p, s] = await Promise.all([
        supabase.rpc('search_profiles', { q: term, max_results: 10 }),
        supabase.from('trip_stops').select('trip_id').ilike('label', like).limit(40),
      ]);
      setPeople((p.data as Profile[]) ?? []);
      const ids = [...new Set(((s.data as { trip_id: string }[]) ?? []).map((x) => x.trip_id))];
      if (ids.length) {
        const r = await supabase.from('trips').select(EXPLORE_SELECT).in('id', ids).neq('status', 'draft').limit(20);
        setTrips((r.data as unknown as Trip[]) ?? []);
      } else setTrips([]);
    }, 300);
    return () => clearTimeout(h);
  }, [q]);

  const searching = q.trim().length >= 2;
  const shownFriendTrips = friendTrips.filter(keepTrip);
  const shownSearchTrips = trips.filter(keepTrip);
  const catOf = (a: FriendAddress) => a.category ?? a.place?.category ?? null;
  const categories = [...new Set(addresses.map(catOf).filter(Boolean) as string[])];
  const shownAddresses = addresses.filter((a) => !category || catOf(a) === category);

  return (
    <Screen title="Explorer">
      <Button label="Mes idées ♡" variant="secondary" onPress={() => router.push('/ideas')} />
      {FUTURE_TRIPS && searching ? <DestinationAdvisor title="Trouver une idée de voyage" pickLabel="Organiser un voyage ici"
        onPick={(d) => router.push({ pathname: '/create', params: { dest: d.name, cc: d.countryCode } })}
        onPickRoadTrip={(t) => router.push({ pathname: '/create', params: { rt: t.key } })} /> : null}
      <Field label="Rechercher" value={q} onChangeText={setQ} placeholder="Une ville, un pays, un ami…" autoCapitalize="none" returnKeyType="search" />

      {searching ? (<>
      <Text style={[type.label, { marginTop: space.sm }]}>Continent</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: space.sm }}>
        <Chip label="Tous" selected={!continent} onPress={() => setContinent(null)} />
        {CONTINENTS.map((c) => <Chip key={c} label={t.continents[c]} selected={continent === c} onPress={() => setContinent(c)} />)}
      </ScrollView>

      <Text style={type.label}>Type de voyage</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: space.sm }}>
        <Chip label="Tous" selected={!groupType} onPress={() => setGroupType(null)} />
        {GROUP_TYPES.map((g) => <Chip key={g.value} label={g.label} selected={groupType === g.value} onPress={() => setGroupType(g.value)} />)}
      </ScrollView>

      <Text style={type.label}>Budget par personne</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: space.sm }}>
        <Chip label="Tous" selected={!budgetTier} onPress={() => setBudgetTier(null)} />
        {BUDGETS.map((b) => <Chip key={b.value} label={b.label} selected={budgetTier === b.value} onPress={() => setBudgetTier(b.value)} />)}
      </ScrollView>

      </>) : null}

      {searching && !people.length && !trips.length ? (
        <EmptyState title="Aucun résultat" text="Essayez un autre nom de ville ou d’utilisateur." />
      ) : null}

      {people.length ? <Text style={[type.h2, { marginBottom: space.sm }]}>Voyageurs</Text> : null}
      {people.map((p) => (
        <Link key={p.id} href={`/user/${p.id}`} asChild>
          <Pressable accessibilityRole="link" style={{ flexDirection: 'row', alignItems: 'center', minHeight: HIT + 12, borderBottomWidth: 1, borderBottomColor: colors.line }}>
            <Avatar path={p.avatar_path} name={p.display_name} size={40} />
            <View style={{ marginLeft: space.md }}>
              <Text style={type.label}>{p.display_name}</Text>
              <Text style={type.small}>@{p.username}{p.is_private ? ' · profil privé' : ''}</Text>
            </View>
          </Pressable>
        </Link>
      ))}

      {searching && shownSearchTrips.length ? <Text style={[type.h2, { marginVertical: space.md }]}>Voyages</Text> : null}
      {searching ? shownSearchTrips.map((tr) => <TripCard key={tr.id} trip={tr} showOwner />) : null}

      {SHOW_IDLE && !searching && addresses.length ? (
        <>
          <Text style={[type.h2, { marginTop: space.md }]}>Les adresses de mes amis</Text>
          {categories.length ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: space.sm }}>
              <Chip label="Tous" selected={!category} onPress={() => setCategory(null)} />
              {categories.map((c) => <Chip key={c} label={categoryOf(c)?.label ?? c} selected={category === c} onPress={() => setCategory(c)} />)}
            </ScrollView>
          ) : null}
          {shownAddresses.map((a) => (
            <View key={a.id} style={{ paddingVertical: space.sm, borderBottomWidth: 1, borderBottomColor: colors.line }}>
              <Text style={type.label}>{a.place?.name ?? 'Lieu'}</Text>
              {catOf(a) ? <Text style={type.small}>{categoryOf(catOf(a))?.label ?? catOf(a)}{a.place?.address ? ` · ${a.place.address}` : ''}</Text>
                : a.place?.address ? <Text style={type.small}>{a.place.address}</Text> : null}
              {a.rating || verdictOf(a.verdict) ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 }}>
                  {a.rating ? <Stars value={a.rating} size={14} label="Note" /> : null}
                  {verdictOf(a.verdict) ? (
                    <View style={{ backgroundColor: verdictOf(a.verdict)!.bg, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 }}>
                      <Text style={{ fontFamily: fonts.bold, fontSize: 12, color: verdictOf(a.verdict)!.color }}>{verdictOf(a.verdict)!.emoji} {verdictOf(a.verdict)!.short}</Text>
                    </View>
                  ) : null}
                </View>
              ) : null}
              <Text style={[type.small, { marginTop: 2 }]}>
                {a.verdict === 'no' ? 'Avis de' : a.verdict === 'meh' ? 'Avis de' : 'Recommandé par'} {a.author?.display_name ?? 'un ami'}{a.source ? ' · ' : ''}
                {a.source ? <Text onPress={() => router.push(`/trip/${a.source!.id}`)} style={{ color: colors.primary }}>{a.source.title}</Text> : null}
              </Text>
              {a.comment ? <Text style={[type.small, { marginTop: 2 }]}>{a.comment}</Text> : null}
              {a.place && a.place.provider !== 'google' && !a.place.verified_at ? <Text style={[type.small, { color: colors.muted, marginTop: 2 }]}>Adresse non vérifiée</Text> : null}
              {a.place ? (
                <Text accessibilityRole="link" onPress={() => Linking.openURL(mapsUrl(a.place!.name, a.place!.address, a.place!.provider === 'google' ? a.place!.external_id : null))}
                  style={[type.small, { color: colors.primary, marginTop: 4, fontFamily: fonts.semibold }]}>Voir sur Google Maps</Text>
              ) : null}
              {a.price ? (
                <Text style={[type.small, { marginTop: 2 }]}>
                  Prix indicatif donné par {a.author?.display_name ?? 'un ami'} : {fmtEur(pricePerPerson(a.price))} par personne{a.price.unit === 'night' ? ' et par nuit' : ''}
                </Text>
              ) : null}
              {FUTURE_TRIPS && me && a.place && a.author?.id !== me ? (
                <View style={{ marginTop: space.sm }}>
                  <Button label={pickFor === a.id ? 'Fermer' : 'Ajouter à mon voyage'} variant="secondary" small onPress={() => openPick(a.id)} />
                  {pickFor === a.id ? (
                    myTrips.length ? myTrips.map((tr) => (
                      <Button
                        key={tr.id}
                        label={a.price
                          ? `${tr.title} · env. ${fmtEur(estimateFor(a.price, Math.max(1, tr.travelers?.count ?? 1), nightsBetween(tr.start_date, tr.end_date)))}`
                          : tr.title}
                        variant="ghost" small disabled={adding} onPress={() => addToTrip(a, tr.id)}
                      />
                    )) : <Text style={type.small}>Vous n’avez pas encore de voyage.</Text>
                  ) : null}
                </View>
              ) : null}
            </View>
          ))}
        </>
      ) : null}

      {addMsg ? <Text style={[type.small, { marginTop: space.sm }]}>{addMsg}</Text> : null}

      {SHOW_IDLE && !searching && shownFriendTrips.length ? (
        <Text style={[type.h2, { marginVertical: space.md }]}>Les voyages de mes amis</Text>
      ) : null}
      {SHOW_IDLE && !searching ? shownFriendTrips.map((tr) => <TripCard key={tr.id} trip={tr} showOwner />) : null}
      {SHOW_IDLE && !searching && (continent || groupType || budgetTier) && !shownFriendTrips.length ? (
        <EmptyState title="Aucun voyage dans ce filtre" text="Essayez un autre continent ou un autre type de voyage." />
      ) : null}
    </Screen>
  );
}
