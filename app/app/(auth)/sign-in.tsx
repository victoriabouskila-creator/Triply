import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { EmailCodeVerify } from '@/components/EmailCodeVerify';
import { PasswordResetCode } from '@/components/PasswordResetCode';
import { BackHeader } from '@/components/Header';
import { Scene } from '@/components/Scene';
import { Button, ErrorText, Field } from '@/components/ui';
import { resetRedirect } from '@/lib/links';
import { supabase } from '@/lib/supabase';
import { colors, space, type } from '@/lib/theme';

export default function SignIn() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [needCode, setNeedCode] = useState(false);
  const [resetSent, setResetSent] = useState(false);

  async function submit() {
    setError(null); setInfo(null); setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setLoading(false);
    if (error && /not confirmed/i.test(error.message)) { setNeedCode(true); return; }
    if (error) setError(error.message === 'Invalid login credentials' ? 'E-mail ou mot de passe incorrect.' : error.message);
  }

  async function reset() {
    setError(null); setInfo(null);
    if (!email.trim()) { setError('Saisissez votre e-mail ci-dessus pour recevoir un code.'); return; }
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: resetRedirect() });
    if (error) setError(/rate limit/i.test(error.message) ? 'Trop d’envois. Réessayez dans quelques minutes.' : error.message);
    else setResetSent(true);
  }

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
      <Scene scene="newyork" height={210} fit="contain">
        <View style={{ position: 'absolute', top: 40, left: 12, backgroundColor: 'rgba(255,255,255,.92)', borderRadius: 999 }}><BackHeader fallback="/welcome" /></View>
      </Scene>
      <View style={{ backgroundColor: colors.bg, borderTopLeftRadius: 28, borderTopRightRadius: 28, marginTop: -26, padding: 20, paddingTop: 24 }}>
        <Text accessibilityRole="header" style={type.title}>Bon retour !</Text>
        <Text style={[type.body, { color: colors.muted, marginBottom: space.lg }]}>Connectez-vous pour retrouver vos carnets.</Text>
        <Field label="E-mail" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" textContentType="emailAddress" />
        {resetSent ? (
          <PasswordResetCode email={email} onCancel={() => setResetSent(false)} />
        ) : (<>
        <Field label="Mot de passe" value={password} onChangeText={setPassword} secureTextEntry autoComplete="password" textContentType="password" />
        <View style={{ alignItems: 'flex-end' }}>
          <Button label="Mot de passe oublié ?" variant="ghost" small onPress={reset} style={{ paddingHorizontal: 0 }} />
        </View>
        <ErrorText>{error}</ErrorText>
        {info ? <Text accessibilityLiveRegion="polite" style={[type.small, { color: colors.certifiedInk, marginBottom: space.md }]}>{info}</Text> : null}
        <Button label="Se connecter" onPress={submit} loading={loading} disabled={!email || !password} />
        {needCode ? (
          <View style={{ marginTop: space.lg }}>
            <Text style={[type.body, { marginBottom: space.sm }]}>Votre adresse n’est pas encore confirmée. Tapez le code reçu par e-mail, ou demandez-en un nouveau.</Text>
            <EmailCodeVerify email={email} />
          </View>
        ) : null}
        </>)}

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 16 }}>
          <View style={{ flex: 1, height: 1, backgroundColor: '#E4DACD' }} /><Text style={type.small}>ou</Text><View style={{ flex: 1, height: 1, backgroundColor: '#E4DACD' }} />
        </View>
        <Button label="Continuer avec Apple" icon="logo-apple" variant="dark" onPress={() => {}} disabled accessibilityHint="Disponible prochainement" />
        <Button label="Continuer avec Google" icon="logo-google" variant="outline" onPress={() => {}} disabled accessibilityHint="Disponible prochainement" />
        <Text style={[type.small, { textAlign: 'center', marginTop: 4 }]}>Apple et Google : disponibles une fois configurés.</Text>
        <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', marginTop: 10 }}>
          <Text style={type.body}>Pas encore de compte ?</Text>
          <Button label="Créer un compte" variant="ghost" small onPress={() => router.replace('/sign-up')} />
        </View>
      </View>
    </ScrollView>
  );
}

