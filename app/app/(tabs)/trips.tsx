import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Image } from 'expo-image';
import { Pressable, Text, View } from 'react-native';
import { ReviewPrompt } from '@/components/ReviewPrompt';
import { TRIP_SELECT, TripCard } from '@/components/TripCard';
import { Avatar, Button, Card, Chip, EmptyState, Screen } from '@/components/ui';
import { type Invitation, myInvitations } from '@/lib/companions';
import { MASCOT } from '@/lib/mascot';
import { useAuth } from '@/lib/auth';
import { FUTURE_TRIPS } from '@/lib/features';
import { t } from '@/lib/i18n';
import { supabase } from '@/lib/supabase';
import { colors, fonts, space, type } from '@/lib/theme';
import { needsReview, tripPhase, type Trip, type TripPhase } from '@/lib/types';

const PHASES: TripPhase[] = ['upcoming', 'ongoing', 'past', 'draft'];
// Voyages réalisés seulement (la préparation de voyages à venir est mise de côté) : les voyages racontés.
const isTold = (tr: Trip) => tr.kind === 'past' || tripPhase(tr) === 'past';

// Uniquement MES voyages (owner_id = moi). Les voyages d'autres personnes
// enregistrés avec un cœur sont dans Profil › Voyages enregistrés.
export default function MyTrips() {
  const { session } = useAuth();
  const router = useRouter();
  const [trips, setTrips] = useState<Trip[]>([]);
  const [phase, setPhase] = useState<TripPhase>(FUTURE_TRIPS ? 'upcoming' : 'past');
  const [loaded, setLoaded] = useState(false);
  const [invites, setInvites] = useState<Invitation[]>([]);

  useFocusEffect(useCallback(() => {
    if (!session) return;
    supabase.from('trips').select(TRIP_SELECT).eq('owner_id', session.user.id)
      .order('start_date', { ascending: true, nullsFirst: false })
      .then(({ data }) => { setTrips((data as unknown as Trip[]) ?? []); setLoaded(true); });
    myInvitations(session.user.id).then(setInvites).catch(() => null);
  }, [session]));

  const groups = useMemo(() => {
    const g: Record<TripPhase, Trip[]> = { upcoming: [], ongoing: [], past: [], draft: [] };
    if (FUTURE_TRIPS) trips.forEach((tr) => g[tripPhase(tr)].push(tr));
    else g.past = trips.filter(isTold);
    g.past.reverse();
    return g;
  }, [trips]);

  return (
    <Screen title="Mes voyages">
      {FUTURE_TRIPS ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: space.md }}>
          {PHASES.map((p) => (
            <Chip key={p} label={`${t.phases[p]} (${groups[p].length})`} selected={phase === p} onPress={() => setPhase(p)} />
          ))}
        </View>
      ) : (
        <Text style={[type.small, { marginBottom: space.md }]}>Vos voyages racontés, avec vos adresses notées jour par jour.</Text>
      )}
      {invites.length ? (
        <Card style={{ backgroundColor: '#FFF1D6' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
            <Image source={MASCOT.salut} style={{ width: 56, height: 56 }} contentFit="contain" />
            <Text style={[type.strong, { flex: 1 }]}>{invites.length > 1 ? 'Des amis disent que vous étiez du voyage !' : 'Un ami dit que vous étiez du voyage !'}</Text>
          </View>
          {invites.map((iv) => (
            <Pressable key={iv.trip_id} accessibilityRole="link" onPress={() => router.push(`/trip/${iv.trip_id}`)}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: space.sm, backgroundColor: colors.card, borderRadius: 14, padding: 10 }}>
              {iv.owner ? <Avatar path={iv.owner.avatar_path} name={iv.owner.display_name} size={34} /> : null}
              <View style={{ flex: 1 }}>
                <Text style={type.strong} numberOfLines={1}>{iv.title}</Text>
                <Text style={type.small}>avec {iv.owner?.display_name ?? 'un ami'} · donnez votre avis</Text>
              </View>
              <Text style={{ color: colors.primary, fontFamily: fonts.semibold }}>Voir</Text>
            </Pressable>
          ))}
        </Card>
      ) : null}
      <ReviewPrompt trips={trips.filter(needsReview)} />
      {loaded && groups[phase].length === 0 ? (
        <EmptyState
          title={trips.length ? 'Rien ici' : 'Aucun voyage pour l’instant'}
          text={FUTURE_TRIPS ? (trips.length ? 'Aucun voyage dans cette catégorie.' : 'Créez votre premier voyage en quelques secondes.') : 'Racontez un voyage que vous avez fait : vos hôtels, restaurants et activités, notés jour par jour.'}
          action={<Button label={FUTURE_TRIPS ? 'Créer un voyage' : 'Raconter un voyage'} onPress={() => router.push('/create')} />}
        />
      ) : null}
      {groups[phase].map((tr) => <TripCard key={tr.id} trip={tr} />)}
      {!FUTURE_TRIPS && loaded && groups.past.length ? <Button label="Raconter un autre voyage" icon="add" variant="secondary" onPress={() => router.push('/create')} /> : null}
      {!loaded ? <Text style={type.small}>Chargement…</Text> : null}
    </Screen>
  );
}
