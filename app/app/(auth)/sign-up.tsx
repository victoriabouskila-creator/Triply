import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Button, ErrorText, Field, Screen } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { colors, HIT, space, type } from '@/lib/theme';

const USERNAME_RE = /^[a-z0-9_.]{3,30}$/;

export default function SignUp() {
  const router = useRouter();
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [ageOk, setAgeOk] = useState(false);
  const [termsOk, setTermsOk] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);

  const uname = username.trim().toLowerCase();
  const valid = displayName.trim() && USERNAME_RE.test(uname) && email.includes('@') && password.length >= 8 && ageOk && termsOk;

  async function submit() {
    setError(null); setLoading(true);
    const { data: taken } = await supabase.rpc('username_available', { candidate: uname });
    if (taken === false) { setLoading(false); setError('Cet identifiant est déjà pris.'); return; }
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { data: { username: uname, display_name: displayName.trim() } },
    });
    setLoading(false);
    if (error) { setError(error.message); return; }
    if (!data.session) setDone(true); // confirmation par e-mail activée
  }

  if (done) {
    return (
      <Screen title="Vérifiez vos e-mails">
        <Text style={type.body}>Un lien de confirmation a été envoyé à {email.trim()}. Ouvrez-le puis connectez-vous.</Text>
        <Button label="Retour à la connexion" onPress={() => router.replace('/sign-in')} style={{ marginTop: space.xl }} />
      </Screen>
    );
  }

  return (
    <Screen title="Créer un compte">
      <Field label="Prénom ou nom affiché" value={displayName} onChangeText={setDisplayName} autoComplete="name" />
      <Field
        label="Identifiant"
        value={username}
        onChangeText={(v) => setUsername(v.toLowerCase())}
        autoCapitalize="none"
        hint="3 à 30 caractères : lettres minuscules, chiffres, point, tiret bas."
        error={username && !USERNAME_RE.test(uname) ? 'Identifiant invalide.' : null}
      />
      <Field label="E-mail" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
      <Field label="Mot de passe" value={password} onChangeText={setPassword} secureTextEntry hint="8 caractères minimum." autoComplete="new-password" />
      <Check checked={ageOk} onToggle={() => setAgeOk(!ageOk)} label="J’ai 15 ans ou plus." />
      <Check checked={termsOk} onToggle={() => setTermsOk(!termsOk)} label="J’accepte les conditions d’utilisation et la politique de confidentialité." />
      <ErrorText>{error}</ErrorText>
      <Button label="Créer mon compte" onPress={submit} loading={loading} disabled={!valid} />
      <Button label="J’ai déjà un compte" variant="ghost" onPress={() => router.replace('/sign-in')} />
    </Screen>
  );
}

function Check({ checked, onToggle, label }: { checked: boolean; onToggle: () => void; label: string }) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      onPress={onToggle}
      style={{ flexDirection: 'row', alignItems: 'center', minHeight: HIT, marginBottom: space.sm }}
    >
      <View style={{
        width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: colors.primary,
        backgroundColor: checked ? colors.primary : 'transparent', marginRight: space.md, alignItems: 'center', justifyContent: 'center',
      }}>
        {checked ? <Text style={{ color: '#fff', fontWeight: '800' }}>✓</Text> : null}
      </View>
      <Text style={[type.body, { flex: 1 }]}>{label}</Text>
    </Pressable>
  );
}
