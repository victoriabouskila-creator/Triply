import { useRouter } from 'expo-router';
import { Text, View } from 'react-native';
import { Button } from '@/components/ui';
import { FUTURE_TRIPS } from '@/lib/features';
import { colors, fonts, radius, space, type } from '@/lib/theme';

// Invitation à noter un voyage terminé : note, avis sur les lieux et hébergements, photos.
export function ReviewPrompt({ trips }: { trips: { id: string; title: string }[] }) {
  const router = useRouter();
  // Plusieurs voyages à noter : bannière supprimée (elle ne servait à rien). Reste visible pour un seul voyage.
  if (!trips.length || trips.length > 1) return null;
  return (
    <View style={{ backgroundColor: colors.sunSoft, borderRadius: radius.lg, padding: space.lg, marginBottom: space.md }}>
      <Text style={{ fontFamily: fonts.display, fontSize: 18, color: colors.ink }}>
        {trips.length > 1 ? `${trips.length} voyages à noter` : FUTURE_TRIPS ? 'Votre voyage est terminé ✈️' : 'Votre avis sur ce voyage ✈️'}
      </Text>
      <Text style={[type.small, { color: colors.ink, marginTop: 2 }]}>
        {FUTURE_TRIPS ? 'Notez-le, donnez votre avis sur ce que vous avez fait et vos hôtels, puis ajoutez vos photos.' : 'Donnez-lui une note, dites ce qui était bien et moins bien, puis ajoutez vos photos.'}
      </Text>
      {trips.slice(0, 3).map((tr) => (
        <Button key={tr.id} label={trips.length > 1 ? `Noter « ${tr.title} »` : 'Donner mon avis'} icon="star-outline" small
          style={{ marginTop: space.sm, alignSelf: 'flex-start' }}
          onPress={() => router.push({ pathname: '/trip/avis', params: { id: tr.id } })} />
      ))}
    </View>
  );
}
