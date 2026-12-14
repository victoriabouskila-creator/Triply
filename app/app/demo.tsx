import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Text, View } from 'react-native';
import { BackHeader } from '@/components/Header';
import { Button, Card, Screen } from '@/components/ui';
import { MASCOT, MASCOT_NAME } from '@/lib/mascot';
import { colors, fonts, space, type } from '@/lib/theme';

// Démo pour présenter FriendTrip. Pas de base de données : tout est fictif et écrit ici.
// Cette page n'est reliée à aucun bouton de l'accueil ; elle n'est visible que par son adresse (/demo).
const DEMOS = [
  {
    who: `${MASCOT_NAME}, la mascotte`,
    title: 'Un week-end à Lisbonne',
    when: 'Exemple fictif · 2 jours',
    stops: [
      { name: 'Mercado da Ribeira', note: 'Le matin : goûter les produits locaux dans la grande halle.' },
      { name: 'Pastéis de Belém', note: 'L’après-midi : un pastel de nata encore tiède.' },
      { name: 'Miradouro da Senhora do Monte', note: 'Le soir : la vue sur la ville au coucher du soleil.' },
    ],
  },
  {
    who: 'Sarah (personnage fictif)',
    title: 'Trois jours à Rome entre amies',
    when: 'Exemple fictif · 3 jours',
    stops: [
      { name: 'Roscioli', note: 'Un dîner à réserver à l’avance, pour les pâtes à la carbonara.' },
      { name: 'Le Colisée', note: 'Arriver tôt le matin, avant la foule.' },
      { name: 'Trastevere', note: 'Une balade le soir dans les ruelles pleines de terrasses.' },
    ],
  },
];

export default function Demo() {
  const router = useRouter();
  return (
    <Screen header={<BackHeader title="Démo FriendTrip" fallback="/welcome" />}>
      <Card>
        <Text style={[type.small, { color: colors.coral, fontFamily: fonts.bold }]}>DÉMONSTRATION · EXEMPLES FICTIFS</Text>
        <Text style={[type.body, { marginTop: 4 }]}>
          Voici à quoi ressemble un voyage partagé sur FriendTrip. Les personnages sont inventés : ils servent seulement à comprendre le principe.
        </Text>
      </Card>

      {DEMOS.map((d) => (
        <Card key={d.title}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
            <Image source={MASCOT.souvenir} style={{ width: 48, height: 48 }} contentFit="contain" accessibilityLabel={d.who} />
            <View style={{ flex: 1 }}>
              <Text style={[type.small, { color: colors.muted }]}>{d.who}</Text>
              <Text style={{ fontFamily: fonts.display, fontSize: 20, color: colors.ink }}>{d.title}</Text>
              <Text style={[type.small, { color: colors.muted }]}>{d.when}</Text>
            </View>
          </View>
          {d.stops.map((s, i) => (
            <View key={s.name} style={{ flexDirection: 'row', gap: space.sm, marginTop: space.md }}>
              <Text style={{ fontFamily: fonts.bold, color: colors.coral, width: 18 }}>{i + 1}</Text>
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: fonts.semibold, fontSize: 15, color: colors.ink }}>{s.name}</Text>
                <Text style={type.small}>{s.note}</Text>
              </View>
            </View>
          ))}
        </Card>
      ))}

      <Button label="Retour à l’accueil" variant="outline" onPress={() => router.replace('/')} />
    </Screen>
  );
}
