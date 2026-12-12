import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Scene } from '@/components/Scene';
import { Button } from '@/components/ui';
import { colors, fonts } from '@/lib/theme';

export default function Welcome() {
  const router = useRouter();
  return (
    <View style={{ flex: 1, backgroundColor: colors.ink }}>
      {/* Haut : le collage occupe l'espace libre, centré. Il suit la largeur de l'écran ; sur un petit écran il est rogné en douceur. */}
      <View style={{ flex: 1, justifyContent: 'center', overflow: 'hidden' }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <View style={{ flexDirection: 'row', gap: 8, padding: 10, transform: [{ rotate: '-4deg' }, { scale: 1.1 }] }}>
          <View style={{ flex: 1, gap: 8 }}>
            <Scene scene="rio" height={0} radius={22} fit="cover" ratio={4 / 3} />
            <Scene scene="nice" height={0} radius={22} fit="cover" ratio={4 / 3} />
          </View>
          <View style={{ flex: 1, gap: 8, paddingTop: 28 }}>
            <Scene scene="losangeles" height={0} radius={22} fit="cover" ratio={4 / 3} />
            <Scene scene="miami" height={0} radius={22} fit="cover" ratio={4 / 3} />
          </View>
        </View>
        <LinearGradient colors={['rgba(20,33,61,0)', colors.ink]} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 40 }} />
      </View>
      {/* Bas : le texte et les boutons, jamais posés sur les images. */}
      <SafeAreaView edges={['bottom']} style={{ paddingHorizontal: 24, paddingBottom: 18, paddingTop: 8 }}>
        <Text style={{ fontFamily: fonts.display, fontSize: 52, letterSpacing: -2, color: '#FFFFFF' }} accessibilityLabel="FriendTrip">
          friend<Text style={{ color: '#FF7A59' }}>trip</Text>
        </Text>
        <Text accessibilityRole="header" style={{ marginTop: 12, fontFamily: fonts.displaySemi, fontSize: 25, lineHeight: 30, color: '#FFFFFF' }}>
          Les bonnes adresses de vos amis, un voyage qui vous ressemble.
        </Text>
        <Text style={{ marginTop: 10, fontFamily: fonts.body, fontSize: 15, lineHeight: 22, color: '#D7DCE8' }}>
          Retrouvez les carnets de voyage de vos proches, enregistrez leurs adresses et laissez l’IA organiser votre prochain séjour.
        </Text>
        <Button label="Créer un compte" onPress={() => router.push('/sign-up')} style={{ marginTop: 22 }} />
        <Button label="Se connecter" variant="outlineLight" onPress={() => router.push('/sign-in')} />
      </SafeAreaView>
    </View>
  );
}
