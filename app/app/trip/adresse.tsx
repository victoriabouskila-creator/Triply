import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Platform, Pressable, Text, View } from 'react-native';
import { BackHeader } from '@/components/Header';
import { Button, Card, Chip, ErrorText, Field, Screen, Stars } from '@/components/ui';
import { PlaceSearchField } from '@/components/PlaceSearchField';
import {
  CATEGORIES, categoryFromTypes, categoryOf, cleanLink, PRICE_UNITS, SLOT_LABEL, VERDICTS,
  type Category, type PriceUnit, type Slot, type Verdict,
} from '@/lib/addresses';
import { useAuth } from '@/lib/auth';
import { liveCity, livePlace } from '@/lib/livecoords';
import { deleteTripPhoto, listTripPhotos, MAX_PHOTOS_PER_ADDRESS, pickTripPhotos, uploadTripPhotos, type TripPhoto } from '@/lib/tripPhotos';
import { Image } from 'expo-image';
import { supabase } from '@/lib/supabase';
import { colors, fonts, HIT, radius, space, type, fieldShadow, shadowLift } from '@/lib/theme';

// Ajouter ou modifier une adresse d'un voyage raconté : le lieu (trouvé sur Google), sa note,
// « je recommande / bof / à éviter », ce qui était bien et moins bien, le prix et un lien.

interface Stop { id: string; label: string; country_code: string | null; position: number }
interface Day { id: string; day_index: number; stop_id: string | null }

export default function AddressEditor() {
  const { trip: tripId, day: dayParam, act } = useLocalSearchParams<{ trip: string; day?: string; act?: string }>();
  const router = useRouter();
  const { session } = useAuth();
  const me = session?.user.id;

  const [stops, setStops] = useState<Stop[]>([]);
  const [days, setDays] = useState<Day[]>([]);
  const [owner, setOwner] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  const [dayId, setDayId] = useState<string | null>(dayParam ?? null);
  const [category, setCategory] = useState<Category | null>(null);
  const [name, setName] = useState('');
  const [slot, setSlot] = useState<Slot | null>(null);
  const [rating, setRating] = useState<number | null>(null);
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [pros, setPros] = useState('');
  const [cons, setCons] = useState('');
  const [price, setPrice] = useState('');
  const [unit, setUnit] = useState<PriceUnit>('total');
  const [link, setLink] = useState('');
  const [placeId, setPlaceId] = useState<string | null>(null);
  const [placeName, setPlaceName] = useState<string | null>(null); // nom du lieu déjà relié
  const [found, setFound] = useState<{ address: string | null; ok: boolean } | null>(null);
  const [searching, setSearching] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Photos : celles déjà en ligne, celles à ajouter et celles à retirer (appliqué à l'enregistrement).
  const [photos, setPhotos] = useState<TripPhoto[]>([]);
  const [newPhotos, setNewPhotos] = useState<string[]>([]);
  const [dropPhotos, setDropPhotos] = useState<TripPhoto[]>([]);

  useEffect(() => {
    if (!tripId) return;
    (async () => {
      const [{ data: t }, { data: d }, a] = await Promise.all([
        supabase.from('trips').select('owner_id, trip_stops(id, label, country_code, position)').eq('id', tripId).maybeSingle(),
        supabase.from('trip_days').select('id, day_index, stop_id').eq('trip_id', tripId).order('day_index'),
        act ? supabase.from('activities').select('day_id, title, category, slot, rating, verdict, pros, cons, link, actual_cost, place_id, places(name, address)').eq('id', act).maybeSingle() : Promise.resolve({ data: null }),
      ]);
      const tr = t as unknown as { owner_id: string; trip_stops: Stop[] } | null;
      setOwner(tr?.owner_id ?? null);
      setStops((tr?.trip_stops ?? []).slice().sort((x, y) => x.position - y.position));
      setDays((d ?? []) as Day[]);
      const row = a.data as unknown as {
        day_id: string; title: string; category: Category | null; slot: Slot; rating: number | null; verdict: Verdict | null;
        pros: string | null; cons: string | null; link: string | null; actual_cost: { amount: number; unit?: PriceUnit } | null;
        place_id: string | null; places: { name: string; address: string | null } | null;
      } | null;
      if (row) {
        setDayId(row.day_id); setCategory(row.category); setName(row.places?.name ?? row.title); setSlot(row.slot);
        setRating(row.rating); setVerdict(row.verdict); setPros(row.pros ?? ''); setCons(row.cons ?? ''); setLink(row.link ?? '');
        if (row.actual_cost?.amount) { setPrice(String(row.actual_cost.amount)); setUnit(row.actual_cost.unit ?? 'total'); }
        setPlaceId(row.place_id); setPlaceName(row.places?.name ?? null);
        if (row.places) setFound({ address: row.places.address, ok: true });
      } else if (!dayParam && d?.length) setDayId(d[0].id);
      if (act) setPhotos((await listTripPhotos(tripId)).filter((ph) => ph.activity_id === act));
      setLoaded(true);
    })();
  }, [tripId, act, dayParam]);

  const stopOf = (id: string | null) => stops.find((s) => s.id === days.find((d) => d.id === id)?.stop_id) ?? stops[0];
  const stop = stopOf(dayId);
  // Centre de la recherche : la ville du jour choisi.
  const [near, setNear] = useState<{ lat: number; lng: number } | null>(null);
  useEffect(() => {
    let alive = true;
    if (stop) liveCity(stop.label, stop.country_code).then((c) => { if (alive) setNear(c); });
    return () => { alive = false; };
  }, [stop?.id]);

  // Recherche du lieu sur Google, autour de la ville de la journée.
  async function locate(): Promise<{ placeId: string | null; address: string | null } | null> {
    const n = name.trim();
    if (!n) return null;
    if (placeId && placeName === n) return { placeId, address: found?.address ?? null };
    setSearching(true);
    const near = stop ? await liveCity(stop.label, stop.country_code) : null;
    const p = await livePlace({ name: n, address: null }, { near, countryCode: stop?.country_code, city: stop?.label });
    setSearching(false);
    if (p?.placeId) {
      setPlaceId(p.placeId); setPlaceName(n); setFound({ address: p.address || null, ok: true });
      return { placeId: p.placeId, address: p.address || null };
    }
    setFound({ address: null, ok: false });
    return null;
  }

  async function save() {
    if (!me || !tripId || saving) return;
    const n = name.trim();
    if (!dayId) { setError('Choisissez le jour.'); return; }
    if (!category) { setError('Choisissez le type d’adresse (hôtel, restaurant…).'); return; }
    if (n.length < 2) { setError('Indiquez le nom du lieu.'); return; }
    const l = link.trim() ? cleanLink(link) : null;
    if (link.trim() && !l) { setError('Le lien ne semble pas valide (ex. : www.hotel-exemple.com).'); return; }
    const amount = Number(price);
    setSaving(true); setError(null);
    try {
      // 1. Le lieu : Google si trouvé (identifiant conservé), sinon le nom saisi.
      let pid = placeId && placeName === n ? placeId : null;
      if (!pid) {
        const g = await locate();
        pid = g?.placeId ?? null;
      }
      if (!pid) {
        const { data: p, error: pe } = await supabase.from('places').insert({
          provider: 'user', name: n.slice(0, 120), address: stop?.label ?? null, country_code: stop?.country_code ?? null,
          category, created_by: me,
        }).select('id').single();
        if (pe || !p) throw new Error(pe?.message ?? 'Lieu non enregistré.');
        pid = p.id as string;
      }
      // Le lieu prend le nom saisi (ex. « Fairmont Royal Palm ») au lieu de l'ancien nom enregistré.
      // Une erreur ici ne bloque pas l'enregistrement de l'adresse.
      await supabase.from('places').update({ name: n.slice(0, 120) }).eq('id', pid);
      // 2. L'adresse notée.
      const row = {
        title: n.slice(0, 120), category, slot: slot ?? categoryOf(category)!.slot, place_id: pid,
        rating, verdict, pros: pros.trim() || null, cons: cons.trim() || null, link: l,
        actual_cost: price && amount > 0 ? { amount, unit } : null, done: true,
      };
      let actId = act ?? null;
      if (act) {
        const { error: ue } = await supabase.from('activities').update({ ...row, day_id: dayId }).eq('id', act);
        if (ue) throw new Error(ue.message);
      } else {
        const { count } = await supabase.from('activities').select('id', { count: 'exact', head: true }).eq('day_id', dayId).eq('slot', row.slot);
        const { data: ins, error: ie } = await supabase.from('activities').insert({
          ...row, trip_id: tripId, day_id: dayId, position: count ?? 0, origin: 'user',
        }).select('id').single();
        if (ie || !ins) throw new Error(ie?.message ?? 'Adresse non enregistrée.');
        actId = ins.id as string;
      }
      // 3. Photos : retraits puis ajouts.
      for (const ph of dropPhotos) await deleteTripPhoto(ph);
      if (newPhotos.length && actId) await uploadTripPhotos({ me, tripId, activityId: actId, uris: newPhotos, startAt: photos.length });
      // 4. Partagée avec les amis (avec la note et le verdict), pour leurs futurs voyages.
      const { data: existing } = await supabase.from('recommendations').select('id').eq('author_id', me).eq('source_trip_id', tripId).eq('place_id', pid).maybeSingle();
      const reco = {
        comment: [pros.trim() && `+ ${pros.trim()}`, cons.trim() && `− ${cons.trim()}`].filter(Boolean).join('\n').slice(0, 1000) || null,
        rating, verdict, category, price: price && amount > 0 ? { amount, unit } : null,
      };
      if (verdict) {
        if (existing) await supabase.from('recommendations').update(reco).eq('id', existing.id);
        else await supabase.from('recommendations').insert({ ...reco, author_id: me, place_id: pid, source_trip_id: tripId, visibility: 'friends' });
      } else if (existing) {
        await supabase.from('recommendations').delete().eq('id', existing.id);
      }
      setSaving(false);
      router.replace({ pathname: '/trip/[id]', params: { id: tripId, jour: dayId, ok: actId ?? '' } });
    } catch (e) {
      setSaving(false);
      setError(e instanceof Error ? e.message : 'Enregistrement impossible.');
    }
  }

  async function remove() {
    if (!act) return;
    const go = Platform.OS === 'web'
      ? window.confirm('Supprimer cette adresse ?')
      : await new Promise<boolean>((res) => Alert.alert('Supprimer cette adresse ?', '', [
          { text: 'Annuler', style: 'cancel', onPress: () => res(false) },
          { text: 'Supprimer', style: 'destructive', onPress: () => res(true) },
        ]));
    if (!go) return;
    if (placeId && me) await supabase.from('recommendations').delete().eq('author_id', me).eq('source_trip_id', tripId).eq('place_id', placeId);
    await supabase.from('activities').delete().eq('id', act);
    router.replace({ pathname: '/trip/[id]', params: { id: tripId, jour: dayId ?? '' } });
  }

  const title = act ? 'Modifier l’adresse' : 'Ajouter une adresse';
  if (!loaded) return <Screen header={<BackHeader title={title} fallback={`/trip/${tripId}`} />}><Text style={type.small}>Chargement…</Text></Screen>;
  if (owner !== me) return <Screen header={<BackHeader title={title} fallback={`/trip/${tripId}`} />}><Text style={type.body}>Seul l’auteur du voyage peut modifier ses adresses.</Text></Screen>;

  return (
    <Screen header={<BackHeader title={title} subtitle={stop?.label} fallback={`/trip/${tripId}`} />}>
      {days.length > 1 ? (
        <>
          <Text style={[type.label, { marginBottom: space.xs }]}>Jour</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: space.md }}>
            {days.map((d) => <Chip key={d.id} label={`Jour ${d.day_index}`} selected={dayId === d.id} onPress={() => setDayId(d.id)} />)}
          </View>
        </>
      ) : null}

      <Text style={[type.label, { marginBottom: space.xs }]}>Type d’adresse</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: space.md }}>
        {CATEGORIES.map((c) => (
          <Pressable key={c.value} accessibilityRole="radio" accessibilityState={{ selected: category === c.value }} onPress={() => setCategory(c.value)}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, paddingHorizontal: 12, borderRadius: 999,
              backgroundColor: category === c.value ? colors.ink : colors.chip }}>
            <Ionicons name={c.icon} size={16} color={category === c.value ? '#FFFFFF' : colors.ink} />
            <Text style={{ fontFamily: fonts.semibold, fontSize: 14, color: category === c.value ? '#FFFFFF' : colors.ink }}>{c.label}</Text>
          </Pressable>
        ))}
      </View>

      <PlaceSearchField label="Nom du lieu" value={name} near={near} cc={stop?.country_code ?? null}
        onChangeText={(v) => { setName(v.slice(0, 120)); if (found && v.trim() !== placeName) setFound(null); }}
        onPicked={(r) => {
          setName(r.name); setPlaceName(r.name);
          if (r.placeId) { setPlaceId(r.placeId); setFound({ address: r.address, ok: true }); } else setFound({ address: null, ok: false });
          if (!category) { const c = categoryFromTypes(r.types); if (c) setCategory(c); }
        }}
        placeholder={category === 'hotel' ? 'Ex. : Hotel Artemide' : category === 'restaurant' ? 'Ex. : Roscioli' : 'Tapez le nom : Colisée, Roscioli…'}
        hint={stop ? `Tapez quelques lettres : les lieux autour de ${stop.label} s’affichent en premier.` : undefined} />
      {searching ? <Text style={[type.small, { marginTop: -space.sm, marginBottom: space.md }]}>Recherche sur la carte…</Text>
        : found ? (
          <View style={{ flexDirection: 'row', gap: 6, marginTop: -space.sm, marginBottom: space.md, alignItems: 'flex-start' }}>
            <Ionicons name={found.ok ? 'checkmark-circle' : 'alert-circle-outline'} size={18} color={found.ok ? colors.lagoonDark : colors.sunInk} />
            <Text style={[type.small, { flex: 1, color: found.ok ? colors.lagoonInk : colors.sunInk }]}>
              {found.ok ? `Trouvé sur la carte${found.address ? ` : ${found.address}` : ''}` : 'Pas de lieu précis sur la carte : il sera enregistré avec la ville, sans localisation. Vous pouvez quand même l’enregistrer.'}
            </Text>
          </View>
        ) : null}

      <Card>
        <Text style={type.h2}>Votre avis</Text>
        <View style={{ marginTop: space.sm }}><Stars value={rating} onChange={setRating} label="Note" size={32} /></View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: space.md, marginBottom: space.md }}>
          {VERDICTS.map((v) => (
            <Pressable key={v.value} accessibilityRole="radio" accessibilityState={{ selected: verdict === v.value }} onPress={() => setVerdict(verdict === v.value ? null : v.value)}
              style={{ minHeight: HIT, paddingHorizontal: 14, borderRadius: radius.md, justifyContent: 'center',
                backgroundColor: verdict === v.value ? v.bg : colors.card, ...(verdict === v.value ? shadowLift : fieldShadow) }}>
              <Text style={{ fontFamily: fonts.bold, fontSize: 15, color: verdict === v.value ? v.color : colors.ink }}>{v.emoji} {v.label}</Text>
            </Pressable>
          ))}
        </View>
        <Field label="👍 Ce qui était bien" value={pros} onChangeText={setPros} maxLength={600} multiline
          placeholder={category === 'hotel' ? 'Calme, très bien placé, petit-déjeuner copieux…' : 'Délicieux, accueil chaleureux, vue incroyable…'} />
        <Field label="👎 Moins bien" value={cons} onChangeText={setCons} maxLength={600} multiline
          placeholder={category === 'hotel' ? 'Chambre petite, bruit de la rue…' : 'Attente, un peu cher, touristique…'} />
      </Card>

      <Card>
        <Text style={type.h2}>Infos pratiques</Text>
        <View style={{ flexDirection: 'row', gap: space.md, alignItems: 'flex-end', marginTop: space.sm }}>
          <View style={{ flex: 1 }}>
            <Field label="Prix payé (€, facultatif)" value={price} onChangeText={(v) => setPrice(v.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" placeholder="Ex. : 120" />
          </View>
        </View>
        {price ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: -space.sm, marginBottom: space.md }}>
            {PRICE_UNITS.map((u) => <Chip key={u.value} label={u.label} selected={unit === u.value} onPress={() => setUnit(u.value)} />)}
          </View>
        ) : null}
        <Field label="Lien (site, réservation, menu… facultatif)" value={link} onChangeText={setLink} maxLength={500}
          autoCapitalize="none" keyboardType="url" placeholder="www.exemple.com" />
        <Text style={[type.label, { marginBottom: space.xs }]}>Moment de la journée</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {(Object.keys(SLOT_LABEL) as Slot[]).map((s) => (
            <Chip key={s} label={SLOT_LABEL[s]} selected={(slot ?? (category ? categoryOf(category)!.slot : null)) === s} onPress={() => setSlot(s)} />
          ))}
        </View>
      </Card>

      <Card>
        <Text style={type.h2}>Vos photos</Text>
        <Text style={[type.small, { marginTop: 2 }]}>Vos amis les verront sur cette adresse, avec votre avis.</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: space.md }}>
          {photos.map((ph) => (
            <PhotoThumb key={ph.id} uri={ph.url} onRemove={() => { setPhotos((l) => l.filter((x) => x.id !== ph.id)); setDropPhotos((l) => [...l, ph]); }} />
          ))}
          {newPhotos.map((u) => <PhotoThumb key={u} uri={u} onRemove={() => setNewPhotos((l) => l.filter((x) => x !== u))} />)}
          {photos.length + newPhotos.length < MAX_PHOTOS_PER_ADDRESS ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Ajouter des photos"
              onPress={async () => {
                const got = await pickTripPhotos(MAX_PHOTOS_PER_ADDRESS - photos.length - newPhotos.length);
                if (got.length) setNewPhotos((l) => [...l, ...got.map((g) => g.uri)]);
              }}
              style={{ width: 92, height: 92, borderRadius: radius.md, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center', ...fieldShadow }}>
              <Ionicons name="camera-outline" size={26} color={colors.ink} />
              <Text style={[type.small, { fontSize: 12, color: colors.ink }]}>Ajouter</Text>
            </Pressable>
          ) : null}
        </View>
      </Card>

      {error ? <ErrorText>{error}</ErrorText> : null}
      <Button label={saving ? 'Enregistrement…' : 'Enregistrer l’adresse'} loading={saving} onPress={save} style={{ marginTop: space.sm }} />
      {act ? <Button label="Supprimer cette adresse" variant="danger" onPress={remove} /> : null}
      <Text style={[type.small, { marginTop: space.sm }]}>Si vous donnez un avis (recommandé, bof ou à éviter), l’adresse apparaît chez vos amis dans « Les adresses de mes amis ».</Text>
    </Screen>
  );
}

function PhotoThumb({ uri, onRemove }: { uri?: string; onRemove: () => void }) {
  return (
    <View style={{ width: 92, height: 92 }}>
      <Image source={uri ? { uri } : undefined} style={{ width: 92, height: 92, borderRadius: radius.md, backgroundColor: colors.chip }} contentFit="cover" accessibilityLabel="Photo de l’adresse" />
      <Pressable accessibilityRole="button" accessibilityLabel="Retirer cette photo" onPress={onRemove} hitSlop={10}
        style={{ position: 'absolute', top: 4, right: 4, width: 26, height: 26, borderRadius: 13, backgroundColor: 'rgba(20,33,61,.65)', alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name="close" size={16} color="#FFFFFF" />
      </Pressable>
    </View>
  );
}
