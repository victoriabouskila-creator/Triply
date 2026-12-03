import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { BackHeader } from '@/components/Header';
import { PersonRow } from '@/components/PersonRow';
import { Button, Card, EmptyState, Screen, SectionTitle, Segmented } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { followRequests, friendRequests, social, type Person, type Request } from '@/lib/social';
import { colors, space, type } from '@/lib/theme';

function since(iso: string) {
  const d = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 86400000));
  return d === 0 ? 'aujourd’hui' : d === 1 ? 'depuis hier' : `depuis ${d} jours`;
}

// Demandes d'amitié reçues / envoyées, et demandes d'abonnement (profil privé).
export default function Requests() {
  const { session } = useAuth();
  const me = session!.user.id;
  const [tab, setTab] = useState<'received' | 'sent'>('received');
  const [req, setReq] = useState<{ received: Request[]; sent: Request[] }>({ received: [], sent: [] });
  const [followers, setFollowers] = useState<Person[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [r, f] = await Promise.all([friendRequests(me), followRequests(me)]);
    setReq(r); setFollowers(f);
  }, [me]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  async function run(p: Promise<{ error: { message: string } | null }>) {
    setError(null);
    const { error } = await p;
    if (error) setError(error.message);
    await load();
  }

  return (
    <Screen header={<BackHeader title="Demandes d’amis" subtitle="Acceptez ou refusez les personnes qui veulent devenir vos amis" fallback="/friends" />}>
      <Segmented label="Demandes d’amitié" value={tab} onChange={setTab} options={[
        { value: 'received', label: `Reçues ${req.received.length}` },
        { value: 'sent', label: `Envoyées ${req.sent.length}` },
      ]} />
      {error ? <Text style={[type.small, { color: colors.danger, marginTop: 8 }]}>{error}</Text> : null}

      <View style={{ marginTop: space.md }}>
        {tab === 'received' ? (
          req.received.length ? req.received.map(({ person, created_at }) => (
            <Card key={person.id} style={{ paddingVertical: 10 }}>
              <PersonRow person={person} subtitle={`@${person.username} · ${since(created_at)}`} />
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Button label="Accepter" onPress={() => run(social.accept(me, person.id))} style={{ flex: 1 }} />
                <Button label="Refuser" variant="outline" onPress={() => run(social.refuse(me, person.id))} style={{ flex: 1 }} />
              </View>
              <Button label="Bloquer" variant="ghost" small onPress={() => run(social.block(me, person.id))} />
            </Card>
          )) : <EmptyState icon="mail-open-outline" title="Aucun message pour l’instant" text="Quand un ami vous invite à voyager avec lui, ça apparaît ici." />
        ) : (
          req.sent.length ? req.sent.map(({ person, created_at }) => (
            <PersonRow key={person.id} person={person} subtitle={`En attente ${since(created_at)}`}
              right={<Button label="Annuler" variant="secondary" small onPress={() => run(social.cancel(me, person.id))} />} />
          )) : <Text style={[type.small, { paddingVertical: space.md }]}>Aucune demande envoyée en attente.</Text>
        )}
      </View>

      <Card style={{ backgroundColor: colors.lagoonSoft, flexDirection: 'row', gap: 10, shadowOpacity: 0 }}>
        <Ionicons name="lock-closed-outline" size={20} color={colors.lagoonInk} />
        <Text style={[type.small, { flex: 1, color: '#12403F' }]}>Accepter une demande donne accès à vos carnets « Amis ». Vos carnets privés restent invisibles.</Text>
      </Card>

      {followers.length ? (
        <>
          <SectionTitle>Demandes d’abonnement</SectionTitle>
          <Text style={[type.small, { marginBottom: space.sm }]}>Votre profil est privé : choisissez qui peut voir vos carnets publics.</Text>
          {followers.map((p) => (
            <PersonRow key={p.id} person={p} right={
              <View style={{ flexDirection: 'row', gap: 6 }}>
                <Button label="Accepter" small onPress={() => run(social.acceptFollower(me, p.id))} />
                <Button label="Refuser" small variant="secondary" onPress={() => run(social.removeFollower(me, p.id))} />
              </View>} />
          ))}
        </>
      ) : null}
    </Screen>
  );
}
