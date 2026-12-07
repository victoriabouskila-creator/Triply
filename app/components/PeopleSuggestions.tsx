import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Avatar, Certified } from '@/components/ui';
import { contactsAvailable, suggestedPeople, suggestionsFromContacts, type Suggestion } from '@/lib/contacts';
import { social } from '@/lib/social';
import { colors, fonts, radius, shadow, space, type } from '@/lib/theme';

// « Personnes à découvrir » : membres de vos contacts (avec votre accord) et voyageurs publics actifs.
export function PeopleSuggestions({ me }: { me: string }) {
  const router = useRouter();
  const [people, setPeople] = useState<Suggestion[]>([]);
  const [done, setDone] = useState<Record<string, 'friend' | 'follow'>>({});
  const [contactsState, setContactsState] = useState<'idle' | 'busy' | 'done' | 'denied' | 'none'>('idle');

  useEffect(() => { suggestedPeople(12).then(setPeople).catch(() => null); }, [me]);

  async function scanContacts() {
    setContactsState('busy');
    try {
      const r = await suggestionsFromContacts();
      if (r === 'denied') { setContactsState('denied'); return; }
      if (r === 'unavailable') { setContactsState('none'); return; }
      setContactsState(r.length ? 'done' : 'none');
      // Les contacts passent en premier, sans doublon.
      setPeople((list) => [...r, ...list.filter((p) => !r.some((c) => c.id === p.id))]);
    } catch { setContactsState('none'); }
  }

  async function act(p: Suggestion) {
    // Contact du téléphone : demande d'ami. Voyageur public : on le suit.
    const kind = p.fromContacts ? 'friend' : 'follow';
    const { error } = kind === 'friend' ? await social.addFriend(me, p.id) : await social.follow(me, p.id);
    if (!error) setDone((d) => ({ ...d, [p.id]: kind }));
  }

  if (!people.length && !contactsAvailable) return null;

  return (
    <View style={{ backgroundColor: colors.card, borderRadius: radius.lg, paddingVertical: space.lg, marginBottom: space.lg, borderWidth: 1, borderColor: colors.line, ...shadow }}>
      <View style={{ paddingHorizontal: space.lg, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text style={type.h2}>Personnes à découvrir</Text>
        <Pressable accessibilityRole="link" onPress={() => router.push('/friends')} hitSlop={8}>
          <Text style={{ fontFamily: fonts.semibold, color: colors.primary, fontSize: 14 }}>Tout voir</Text>
        </Pressable>
      </View>

      {contactsAvailable && contactsState !== 'done' ? (
        <Pressable accessibilityRole="button" onPress={scanContacts} disabled={contactsState === 'busy'}
          style={{ marginHorizontal: space.lg, marginTop: space.md, flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.md, borderRadius: radius.md, backgroundColor: colors.lagoonSoft }}>
          <Ionicons name="call-outline" size={20} color={colors.lagoonInk} />
          <Text style={{ flex: 1, fontFamily: fonts.semibold, fontSize: 14, color: colors.lagoonInk }}>
            {contactsState === 'busy' ? 'Recherche dans vos contacts…'
              : contactsState === 'denied' ? 'Accès aux contacts refusé : vous pouvez l’autoriser dans les Réglages.'
              : contactsState === 'none' ? 'Aucun de vos contacts n’est encore sur Triply.'
              : 'Retrouver mes contacts sur Triply'}
          </Text>
        </Pressable>
      ) : null}

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm, paddingHorizontal: space.lg, paddingTop: space.md }}>
        {people.map((p) => (
          <View key={p.id} style={{ width: 140, alignItems: 'center', padding: space.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.bg }}>
            <Pressable accessibilityRole="link" accessibilityLabel={`Profil de ${p.display_name}`} onPress={() => router.push(`/user/${p.id}`)} style={{ alignItems: 'center' }}>
              <Avatar path={p.avatar_path} name={p.display_name} size={56} />
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: space.sm }}>
                <Text numberOfLines={1} style={{ fontFamily: fonts.semibold, fontSize: 14, color: colors.ink, maxWidth: 100 }}>{p.display_name}</Text>
                {p.is_creator ? <Certified size={13} /> : null}
              </View>
              <Text numberOfLines={1} style={[type.small, { fontSize: 12 }]}>
                {p.fromContacts ? 'Dans vos contacts' : p.trips_count ? `${p.trips_count} voyage${p.trips_count > 1 ? 's' : ''} public${p.trips_count > 1 ? 's' : ''}` : 'Voyageur'}
              </Text>
            </Pressable>
            <Pressable accessibilityRole="button" disabled={!!done[p.id]} onPress={() => act(p)}
              style={{ marginTop: space.sm, minHeight: 36, alignSelf: 'stretch', borderRadius: 999, alignItems: 'center', justifyContent: 'center',
                backgroundColor: done[p.id] ? colors.chip : p.fromContacts ? colors.primary : colors.lagoonDark }}>
              <Text style={{ fontFamily: fonts.bold, fontSize: 13, color: done[p.id] ? colors.muted : '#FFFFFF' }}>
                {done[p.id] === 'friend' ? 'Demande envoyée' : done[p.id] === 'follow' ? 'Suivi ✓' : p.fromContacts ? 'Ajouter' : 'Suivre'}
              </Text>
            </Pressable>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}
