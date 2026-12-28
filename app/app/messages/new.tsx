import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text } from 'react-native';
import { BackHeader } from '@/components/Header';
import { PersonRow } from '@/components/PersonRow';
import { Button, EmptyState, ErrorText, Field, Screen } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { startDm } from '@/lib/messages';
import { myFriends, type Person } from '@/lib/social';
import { space, type } from '@/lib/theme';

// Choisir l'ami à qui écrire (ou à qui envoyer une publication, si ?post= est donné).
export default function NewMessage() {
  const router = useRouter();
  const { session } = useAuth();
  const me = session!.user.id;
  const { post, story } = useLocalSearchParams<{ post?: string; story?: string }>();
  const [friends, setFriends] = useState<Person[] | null>(null);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { myFriends(me).then(setFriends); }, [me]);

  const shown = (friends ?? []).filter((f) => {
    const t = q.trim().toLowerCase();
    return !t || f.display_name.toLowerCase().includes(t) || (f.username ?? '').toLowerCase().includes(t);
  });

  async function open(p: Person) {
    setError(null); setBusy(p.id);
    try {
      const id = await startDm(p.id);
      router.replace({ pathname: '/messages/[id]', params: post ? { id, post } : story ? { id, story } : { id } });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Conversation impossible.');
    } finally { setBusy(null); }
  }

  return (
    <Screen header={<BackHeader title={post || story ? 'Envoyer à un ami' : 'Nouveau message'} fallback="/messages" />}>
      {post || story ? <Text style={[type.body, { marginBottom: space.md }]}>Choisissez l’ami qui recevra {story ? 'cette story' : 'cette publication'}.</Text> : null}
      <Field label="Rechercher un ami" value={q} onChangeText={setQ} autoCapitalize="none" placeholder="Prénom ou identifiant" />
      <ErrorText>{error}</ErrorText>
      {friends && !friends.length ? (
        <EmptyState icon="people-outline" title="Pas encore d’amis" text="Les messages se font entre amis. Ajoutez des amis depuis la page Amis."
          action={<Button label="Trouver des amis" onPress={() => router.push('/friends')} />} />
      ) : null}
      {shown.map((p) => (
        <PersonRow key={p.id} person={p}
          right={<Button label="Écrire" small variant="secondary" loading={busy === p.id} onPress={() => open(p)} />} />
      ))}
    </Screen>
  );
}
