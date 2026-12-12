import { Image } from 'expo-image';
import { type ReactNode, useEffect, useState } from 'react';
import { Platform, ScrollView, Text, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { Button } from '@/components/ui';
import { colors, fieldShadow, fonts, radius, shadow, space, type } from '@/lib/theme';

/*
 * Page « pare-feu » de la version web : sur un téléphone, FriendTrip ne s'ouvre que
 * depuis l'icône de l'écran d'accueil. Dans le navigateur, on explique comment l'ajouter.
 * Pas de blocage : sur ordinateur, en local (développement), dans l'appli native,
 * ni pour la page « nouveau mot de passe » ouverte depuis un e-mail.
 */

type Kind = 'ios' | 'ios-other' | 'android' | 'in-app';

function detect(): Kind | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  // Aperçu depuis un ordinateur : ajouter ?installer (iPhone) ou ?installer=android à l'adresse.
  const preview = new URLSearchParams(window.location.search).get('installer');
  if (preview !== null) return preview === 'android' ? 'android' : 'ios';
  const host = window.location.hostname;
  if (host === 'localhost' || host === '127.0.0.1' || host.endsWith('.local')) return null;
  if (window.location.pathname.includes('reset-password')) return null;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  const standalone = nav.standalone === true || window.matchMedia?.('(display-mode: standalone)').matches
    || window.matchMedia?.('(display-mode: fullscreen)').matches;
  if (standalone) return null;
  const ua = nav.userAgent || '';
  const ios = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && (nav.maxTouchPoints ?? 0) > 1);
  const android = /Android/i.test(ua);
  if (!ios && !android) return null; // ordinateur : accès libre
  if (/Instagram|FBAN|FBAV|FB_IAB|TikTok|musical_ly|Snapchat|LinkedInApp|Line\/|MicroMessenger|GSA\//i.test(ua)) return 'in-app';
  if (ios) return /CriOS|FxiOS|EdgiOS|OPiOS/i.test(ua) ? 'ios-other' : 'ios';
  return 'android';
}

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

export function InstallGate({ children }: { children: ReactNode }) {
  const [kind] = useState<Kind | null>(detect);
  const [install, setInstall] = useState<InstallEvent | null>(null);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    if (kind !== 'android') return;
    const onPrompt = (e: Event) => { e.preventDefault(); setInstall(e as InstallEvent); };
    const onDone = () => setInstalled(true);
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onDone);
    return () => { window.removeEventListener('beforeinstallprompt', onPrompt); window.removeEventListener('appinstalled', onDone); };
  }, [kind]);

  if (!kind) return <>{children}</>;

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ padding: space.xl, paddingTop: 48, paddingBottom: 64, gap: space.lg }}>
      <View style={{ alignItems: 'center', gap: space.md }}>
        <Image source={require('../assets/icon.png')} style={{ width: 96, height: 96, borderRadius: 22, ...shadow }} contentFit="cover" accessibilityLabel="Icône FriendTrip" />
        <Text style={[type.title, { textAlign: 'center' }]}>Installez FriendTrip</Text>
        <Text style={[type.body, { textAlign: 'center', color: colors.muted }]}>
          FriendTrip s’utilise comme une appli : ajoutez-la à votre écran d’accueil, puis ouvrez-la depuis son icône. C’est gratuit et ça prend 10 secondes.
        </Text>
      </View>

      {kind === 'in-app' ? (
        <Steps steps={[
          { icon: <DotsIcon />, text: <>Touchez <B>⋯</B> (en haut ou en bas de l’écran).</> },
          { icon: <CompassIcon />, text: <>Choisissez <B>Ouvrir dans le navigateur</B> (Safari sur iPhone, Chrome sur Android).</> },
          { icon: <HomeIcon />, text: <>Vous verrez alors comment ajouter FriendTrip à l’écran d’accueil.</> },
        ]} />
      ) : null}

      {kind === 'ios' || kind === 'ios-other' ? (
        <>
          {kind === 'ios-other' ? (
            <Note>Plus simple avec <B>Safari</B> : copiez ce lien et ouvrez-le dans Safari. Sinon, suivez les mêmes étapes avec le bouton Partager de votre navigateur.</Note>
          ) : null}
          <Steps steps={[
            { icon: <DotsIcon />, text: <>Touchez les <B>trois petits points ⋯</B> en bas à droite de l’écran.</> },
            { icon: <ShareIcon />, text: <>Touchez <B>Partager</B>.</> },
            { icon: <PlusIcon />, text: <>Touchez <B>+ Sur l’écran d’accueil</B> (faites défiler vers le bas si vous ne le voyez pas).</> },
            { icon: <CheckIcon />, text: <>Touchez <B>Ajouter</B> en haut à droite.</> },
            { icon: <HomeIcon />, text: <>Ouvrez <B>FriendTrip</B> depuis l’icône soleil sur votre écran d’accueil.</> },
          ]} />
        </>
      ) : null}

      {kind === 'android' ? (
        installed ? (
          <Note>FriendTrip est installée ✨ Ouvrez-la depuis l’icône soleil sur votre écran d’accueil.</Note>
        ) : (
          <>
            {install ? (
              <Button label="Installer FriendTrip" icon="download" onPress={async () => {
                await install.prompt();
                const { outcome } = await install.userChoice;
                if (outcome === 'accepted') setInstalled(true);
                setInstall(null);
              }} />
            ) : null}
            <Steps steps={[
              { icon: <DotsIcon vertical />, text: <>{install ? 'Ou bien touchez' : 'Touchez'} le menu <B>⋮</B> en haut à droite de Chrome.</> },
              { icon: <PlusIcon />, text: <>Choisissez <B>Ajouter à l’écran d’accueil</B> (ou <B>Installer l’application</B>), puis <B>Installer</B>.</> },
              { icon: <HomeIcon />, text: <>Ouvrez <B>FriendTrip</B> depuis l’icône soleil sur votre écran d’accueil.</> },
            ]} />
          </>
        )
      ) : null}

      <Text style={[type.small, { textAlign: 'center' }]}>Déjà fait ? Fermez cette page et touchez l’icône FriendTrip sur votre écran d’accueil.</Text>
    </ScrollView>
  );
}

function B({ children }: { children: ReactNode }) {
  return <Text style={{ fontFamily: fonts.bold }}>{children}</Text>;
}

function Note({ children }: { children: ReactNode }) {
  return (
    <View style={{ backgroundColor: colors.lagoonSoft, borderRadius: radius.lg, padding: space.md }}>
      <Text style={[type.body, { color: colors.lagoonInk }]}>{children}</Text>
    </View>
  );
}

function Steps({ steps }: { steps: { icon: ReactNode; text: ReactNode }[] }) {
  return (
    <View style={{ gap: space.md }}>
      {steps.map((s, i) => (
        <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: colors.card, borderRadius: radius.lg, padding: space.md, ...fieldShadow }}>
          <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: '#fff', fontFamily: fonts.bold, fontSize: 14 }}>{i + 1}</Text>
          </View>
          <Text style={[type.body, { flex: 1 }]}>{s.text}</Text>
          <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}>{s.icon}</View>
        </View>
      ))}
    </View>
  );
}

const ICON = { width: 24, height: 24, viewBox: '0 0 24 24' } as const;
const stroke = { stroke: '#0A84FF', strokeWidth: 1.8, fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

function ShareIcon() {
  return (
    <Svg {...ICON}>
      <Path d="M8 9H6.5A1.5 1.5 0 0 0 5 10.5v9A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5v-9A1.5 1.5 0 0 0 17.5 9H16" {...stroke} />
      <Path d="M12 14V3M8.5 6.5 12 3l3.5 3.5" {...stroke} />
    </Svg>
  );
}
function PlusIcon() {
  return (
    <Svg {...ICON}>
      <Rect x="4" y="4" width="16" height="16" rx="4" {...stroke} />
      <Path d="M12 8.5v7M8.5 12h7" {...stroke} />
    </Svg>
  );
}
function CheckIcon() {
  return (
    <Svg {...ICON}>
      <Circle cx="12" cy="12" r="8.5" {...stroke} />
      <Path d="m8.5 12.2 2.4 2.4 4.6-4.8" {...stroke} />
    </Svg>
  );
}
function HomeIcon() {
  return <Image source={require('../assets/icon.png')} style={{ width: 26, height: 26, borderRadius: 7 }} />;
}
function DotsIcon({ vertical }: { vertical?: boolean }) {
  const pts = vertical ? [[12, 6], [12, 12], [12, 18]] : [[6, 12], [12, 12], [18, 12]];
  return (
    <Svg {...ICON}>
      {pts.map(([x, y]) => <Circle key={`${x}-${y}`} cx={x} cy={y} r="1.8" fill="#0A84FF" />)}
    </Svg>
  );
}
function CompassIcon() {
  return (
    <Svg {...ICON}>
      <Circle cx="12" cy="12" r="8.5" {...stroke} />
      <Path d="m15 9-2 4-4 2 2-4z" {...stroke} />
    </Svg>
  );
}
