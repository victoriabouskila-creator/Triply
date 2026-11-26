import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { Button, ErrorText, Field, Screen } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { colors, space, type } from '@/lib/theme';

export default function SignIn() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit() {
    setError(null); setInfo(null); setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setLoading(false);
    if (error) setError(error.message === 'Invalid login credentials' ? 'E-mail ou mot de passe incorrect.' : error.message);
  }

  async function reset() {
    setError(null);
    if (!email.trim()) { setError('Saisissez votre e-mail pour recevoir le lien.'); return; }
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim());
    if (error) setError(error.message); else setInfo('Si un compte existe, un e-mail de réinitialisation vient d’être envoyé.');
  }

  return (
    <Screen>
      <View style={{ marginTop: space.xxl, marginBottom: space.xl }}>
        <Text style={[type.title, { fontSize: 40, color: colors.primary }]}>Triply</Text>
        <Text style={[type.body, { color: colors.muted }]}>Un voyage qui vous ressemble, inspiré par vos amis.</Text>
      </View>
      <Field label="E-mail" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" textContentType="emailAddress" />
      <Field label="Mot de passe" value={password} onChangeText={setPassword} secureTextEntry autoComplete="password" textContentType="password" />
      <ErrorText>{error}</ErrorText>
      {info ? <Text style={[type.small, { color: colors.success, marginBottom: space.md }]}>{info}</Text> : null}
      <Button label="Se connecter" onPress={submit} loading={loading} disabled={!email || !password} />
      <Button label="Mot de passe oublié ?" variant="ghost" onPress={reset} />
      <Button label="Créer un compte" variant="secondary" onPress={() => router.push('/sign-up')} />
    </Screen>
  );
}
