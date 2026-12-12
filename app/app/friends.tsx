import { useFocusEffect, useRouter } from 'expo-router';
import QRCode from 'qrcode';
import { useCallback, useEffect, useState } from 'react';
import { Modal, Pressable, Share, Text, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { BackHeader } from '@/components/Header';
import { PersonRow } from '@/components/PersonRow';
import { Button, EmptyState, Field, Screen, SectionTitle, Segmented } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { profileLink } from '@/lib/links';
import { myFollowers, myFollowing, myFriends, pendingCount, PERSON, social, type Person } from '@/lib/social';
import { supabase } from '@/lib/supabase';
import { colors, fonts, radius, space, type } from '@/lib/theme';

type Tab = 'friends' | 'followers' | 'following';

export default function Friends() {
  const { session, profile } = useAuth();
  const me = session!.user.id;
  const router = useRouter();
  const [tab, setTab] = useState<Tab>('friends');
  const [lists, setLists] = useState<Record<Tab, Person[]>>({ friends: [], followers: [], following: [] });
  const [pending, setPending] = useState(0);
  const [suggestions, setSuggestions] = useState<(Person & { mutual_count: number })[]>([]);
  const [creators, setCreators] = useState<Person[]>([]);
  const [done, setDone] = useState<Record<string, string>>({});
  const [q, setQ] = useState('');
  const [results, setResults] = useState<Person[]>([]);
  const [qr, setQr] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [f, fo, fi, p, s, c] = await Promise.all([
      myFriends(me), myFollowers(me), myFollowing(me), pendingCount(me),
      supabase.rpc('suggest_friends', { max_results: 8 }), supabase.rpc('suggest_creators', { max_results: 6 }),
    ]);
    setLists({ friends: f, followers: fo, following: fi });
    setPending(p);
    setSuggestions((s.data as any[]) ?? []);
    setCreators((c.data as Person[]) ?? []);
  }, [me]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) { setResults([]); return; }
    const h = setTimeout(async () => {
      const { data } = await supabase.rpc('search_profiles', { q: term, max_results: 15 }).select(PERSON);
      setResults((data as Person[]) ?? []);
    }, 300);
    return () => clearTimeout(h);
  }, [q]);

  const link = profile ? profileLink(profile.username) : '';
  async function invite() {
    await Share.share({ message: `Rejoins-moi sur FriendTrip pour partager nos carnets de voyage : ${link}` });
  }
  async function showQr() {
    setQr(await QRCode.toString(link, { type: 'svg', margin: 1, color: { dark: '#14213D', light: '#FFFFFF' } }));
  }
  async function act(id: string, fn: () => Promise<{ error: { message: string } | null }>, label: string) {
    const { error } = await fn();
    setDone((d) => ({ ...d, [id]: error ? 'Impossible' : label }));
  }

  const list = lists[tab];
  return (
    <Screen header={<BackHeader title="Amis et communauté" />}>
      <Field label="Rechercher une personne" value={q} onChangeText={setQ} placeholder="Nom ou @identifiant" autoCapitalize="none" returnKeyType="search" />
      {q.trim().length >= 2 ? (
        results.length ? results.map((p) => <PersonRow key={p.id} person={p} />) : <Text style={type.small}>Aucun voyageur trouvé.</Text>
      ) : (
        <>
          <View style={{ flexDirection: 'row', gap: 10, marginBottom: space.md }}>
            <Button label="Inviter par lien" icon="link" variant="dark" onPress={invite} style={{ flex: 1, paddingHorizontal: 12 }} />
            <Button label="Mon QR code" icon="qr-code-outline" variant="outline" onPress={showQr} style={{ flex: 1, paddingHorizontal: 12 }} disabled={!link.startsWith('http')} accessibilityHint="Disponible quand la version web est en ligne" />
          </View>

          <Segmented label="Listes" value={tab} onChange={setTab} options={[
            { value: 'friends', label: `Amis ${lists.friends.length}` },
            { value: 'followers', label: `Abonnés ${lists.followers.length}` },
            { value: 'following', label: `Abonnements ${lists.following.length}` },
          ]} />
          <Pressable accessibilityRole="link" onPress={() => router.push('/requests')}
            style={{ marginTop: space.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: pending ? colors.coralSoft : colors.chip, borderRadius: radius.md, minHeight: 48, paddingHorizontal: 14 }}>
            <Text style={{ fontFamily: fonts.bold, fontSize: 15, color: pending ? colors.coralInk : colors.ink }}>Demandes reçues et envoyées</Text>
            <Text style={{ fontFamily: fonts.bold, fontSize: 15, color: pending ? colors.coralInk : colors.muted }}>{pending || ''} ›</Text>
          </Pressable>

          <View style={{ marginTop: space.sm }}>
            {list.length ? list.map((p) => <PersonRow key={p.id} person={p} />) : (
              <Text style={[type.small, { paddingVertical: space.md }]}>
                {tab === 'friends' ? 'Pas encore d’amis : invitez-les avec votre lien.' : tab === 'followers' ? 'Personne ne vous suit encore.' : 'Vous ne suivez personne pour l’instant.'}
              </Text>
            )}
          </View>

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginTop: space.md }}>
            <Text style={type.small}><Text style={{ color: colors.primary, fontFamily: fonts.bold }}>+ Ami</Text> : demande à accepter, accès à ses carnets « Amis ».</Text>
            <Text style={type.small}><Text style={{ color: colors.lagoonDark, fontFamily: fonts.bold }}>Suivre</Text> : voir ses carnets publics, sans demande.</Text>
          </View>

          {suggestions.length ? <SectionTitle>Suggestions</SectionTitle> : null}
          {suggestions.map((p) => (
            <PersonRow key={p.id} person={p} subtitle={`${p.mutual_count} ami${p.mutual_count > 1 ? 's' : ''} en commun`}
              right={done[p.id] ? <Text style={type.small}>{done[p.id]}</Text> : <Button label="+ Ami" small onPress={() => act(p.id, () => social.addFriend(me, p.id), 'Demande envoyée')} />} />
          ))}

          {creators.length ? <SectionTitle>Créateurs à découvrir</SectionTitle> : null}
          {creators.map((p) => (
            <PersonRow key={p.id} person={p}
              right={done[p.id] ? <Text style={type.small}>{done[p.id]}</Text> : <Button label="Suivre" variant="follow" small onPress={() => act(p.id, () => social.follow(me, p.id), 'Abonné ✓')} />} />
          ))}
          {!suggestions.length && !creators.length && !lists.friends.length ? (
            <EmptyState icon="people-outline" title="Votre communauté démarre ici" text="Partagez votre lien d’invitation : vos amis apparaîtront ici dès leur inscription." />
          ) : null}
        </>
      )}

      <Modal visible={!!qr} transparent animationType="fade" onRequestClose={() => setQr(null)}>
        <Pressable onPress={() => setQr(null)} style={{ flex: 1, backgroundColor: 'rgba(20,33,61,.6)', alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ backgroundColor: '#FFFFFF', borderRadius: 28, padding: 24, alignItems: 'center' }}>
            {qr ? <SvgXml xml={qr} width={220} height={220} accessibilityLabel="QR code de mon profil" /> : null}
            <Text style={[type.strong, { marginTop: 12 }]}>@{profile?.username}</Text>
            <Text style={type.small}>Faites scanner ce code pour m’ajouter</Text>
          </View>
        </Pressable>
      </Modal>
    </Screen>
  );
}
