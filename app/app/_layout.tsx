import { BricolageGrotesque_600SemiBold, BricolageGrotesque_800ExtraBold } from '@expo-google-fonts/bricolage-grotesque';
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold } from '@expo-google-fonts/inter';
import { useFonts } from 'expo-font';
import { Stack, useRouter, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, type ReactNode } from 'react';
import { ActivityIndicator, Platform, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { InstallGate } from '@/components/InstallGate';
import { IntroClip } from '@/components/IntroClip';
import { MascotGuide } from '@/components/MascotGuide';
import { AuthProvider, onboarding, recovery, useAuth } from '@/lib/auth';
import { isConfigured } from '@/lib/supabase';
import { colors, space, type } from '@/lib/theme';

SplashScreen.preventAutoHideAsync().catch(() => {});

// Écrans accessibles sans être connecté
const PUBLIC = new Set(['(auth)', 'reset-password', 'demo']);

function Gate() {
  const { session, loading } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    const top = segments[0] ?? '';
    if (!session && !PUBLIC.has(top)) router.replace('/welcome');
    else if (session && top === '(auth)' && !recovery.pending) router.replace(onboarding.pending ? '/onboarding' : '/');
  }, [session, loading, segments, router]);

  if (loading) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg }}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg }, animation: 'slide_from_right' }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="(auth)" options={{ animation: 'fade' }} />
      <Stack.Screen name="story/[id]" options={{ animation: 'fade', presentation: 'fullScreenModal', contentStyle: { backgroundColor: '#000' } }} />
    </Stack>
  );
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    BricolageGrotesque_600SemiBold, BricolageGrotesque_800ExtraBold,
    Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold,
  });
  useEffect(() => { if (fontsLoaded) SplashScreen.hideAsync().catch(() => {}); }, [fontsLoaded]);
  if (!fontsLoaded) return null;

  if (!isConfigured) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', padding: space.xl, backgroundColor: colors.bg }}>
        <Text style={type.h2}>Configuration manquante</Text>
        <Text style={[type.body, { marginTop: space.sm }]}>Le projet Supabase n’est pas renseigné (voir README).</Text>
      </View>
    );
  }
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <StatusBar style="dark" />
        <PhoneFrame><InstallGate><IntroClip after={<MascotGuide />}><Gate /></IntroClip></InstallGate></PhoneFrame>
      </AuthProvider>
    </SafeAreaProvider>
  );
}

// Sur ordinateur (web), l'appli reste au format téléphone, centrée : elle ne s'étire pas sur toute la fenêtre.
const PHONE_MAX = 480;
function PhoneFrame({ children }: { children: ReactNode }) {
  if (Platform.OS !== 'web') return <>{children}</>;
  return (
    <View style={{ flex: 1, backgroundColor: '#EFE7DC', alignItems: 'center' }}>
      <View style={{ flex: 1, width: '100%', maxWidth: PHONE_MAX, backgroundColor: colors.bg, overflow: 'hidden' }}>{children}</View>
    </View>
  );
}
