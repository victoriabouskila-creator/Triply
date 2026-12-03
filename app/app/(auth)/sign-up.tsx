import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { Check, Steps } from '@/components/Form';
import { BackHeader } from '@/components/Header';
import { Scene } from '@/components/Scene';
import { Button, Chip, ErrorText, Field, Screen } from '@/components/ui';
import { onboarding } from '@/lib/auth';
import { siteUrl } from '@/lib/links';
import { supabase } from '@/lib/supabase';
import { colors, fonts, space, type } from '@/lib/theme';

const USERNAME_RE = /^[a-z0-9_.]{3,30}$/;
const AGE_RANGES = ['15-17', '18-24', '25-34', '35-44', '45-54', '55+'];

function strength(p: string) {
  let s = 0;
  if (p.length >= 8) s++;
  if (p.length >= 12) s++;
  if (/[A-Z]/.test(p) && /[a-z]/.test(p)) s++;
  if (/\d/.test(p) || /[^A-Za-z0-9]/.test(p)) s++;
  return Math.min(s, 4);
}
const STRENGTH = ['Trop court', 'Faible', 'Correct', 'Solide', 'Très solide'];

function frError(m: string) {
  if (/rate limit/i.test(m)) return 'Trop d’inscriptions en peu de temps. Réessayez dans quelques minutes.';
  if (/already registered/i.test(m)) return 'Un compte existe déjà avec cet e-mail. Connectez-vous ou utilisez « Mot de passe oublié ».';
  if (/signups? (are|is) disabled/i.test(m)) return 'Les inscriptions sont momentanément fermées.';
  if (/password/i.test(m)) return 'Mot de passe refusé : 8 caractères minimum.';
  return m;
}

export default function SignUp() {
  const router = useRouter();
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [available, setAvailable] = useState<boolean | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [ageOk, setAgeOk] = useState(false);
  const [termsOk, setTermsOk] = useState(false);
  const [ageRange, setAgeRange] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);
  const [resendMsg, setResendMsg] = useState<string | null>(null);
  const [resendWait, setResendWait] = useState(0);

  useEffect(() => {
    if (resendWait <= 0) return;
    const t = setTimeout(() => setResendWait(resendWait - 1), 1000);
    return () => clearTimeout(t);
  }, [resendWait]);

  async function resend() {
    setResendMsg(null);
    const { error } = await supabase.auth.resend({ type: 'signup', email: email.trim(), options: { emailRedirectTo: siteUrl() } });
    if (error) {
      setResendMsg(/rate limit/i.test(error.message) ? 'Trop d’envois. Réessayez dans quelques minutes.' : 'Le message n’a pas pu être renvoyé. Réessayez plus tard.');
      return;
    }
    setResendMsg('Un nouveau lien a été envoyé. Pensez aux courriers indésirables.');
    setResendWait(60);
  }

  const uname = username.trim().toLowerCase();
  const score = strength(password);

  useEffect(() => {
    setAvailable(null);
    if (!USERNAME_RE.test(uname)) return;
    const h = setTimeout(async () => {
      const { data } = await supabase.rpc('username_available', { candidate: uname });
      setAvailable(data === true);
    }, 350);
    return () => clearTimeout(h);
  }, [uname]);

  const valid = displayName.trim() && USERNAME_RE.test(uname) && available !== false && email.includes('@') && password.length >= 8 && ageOk && termsOk;

  async function submit() {
    setError(null); setLoading(true);
    onboarding.pending = true;
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { data: { username: uname, display_name: displayName.trim(), age_range: ageRange }, emailRedirectTo: siteUrl() },
    });
    setLoading(false);
    if (error) { onboarding.pending = false; setError(frError(error.message)); return; }
    if (!data.session) setDone(true); // confirmation par e-mail activée sur le projet
  }

  if (done) {
    return (
      <Screen header={<BackHeader fallback="/welcome" />}>
        <Text style={type.title}>Vérifiez vos e-mails</Text>
        <Text style={[type.body, { marginTop: space.sm }]}>Un lien de confirmation a été envoyé à {email.trim()}. Ouvrez-le (pensez aux courriers indésirables) : vous serez connecté automatiquement.</Text>
        <Button label="Aller à la connexion" onPress={() => router.replace('/sign-in')} style={{ marginTop: space.xl }} />
        <Button
          label={resendWait > 0 ? `Renvoyer l’e-mail (${resendWait} s)` : 'Renvoyer l’e-mail'}
          variant="secondary"
          onPress={resend}
          disabled={resendWait > 0}
          style={{ marginTop: space.sm }}
        />
        {resendMsg ? <Text style={[type.small, { marginTop: space.sm, color: colors.muted }]}>{resendMsg}</Text> : null}
      </Screen>
    );
  }

  const unameState = !username ? null : !USERNAME_RE.test(uname) ? 'invalid' : available === null ? 'checking' : available ? 'ok' : 'taken';
  return (
    <Screen header={<><BackHeader fallback="/welcome" subtitle="Étape 1 sur 2" /><Steps current={1} total={2} /></>} bottomPad={40}>
      <Scene scene="greece" height={0} radius={24} style={{ marginBottom: space.lg }} />
      <Text accessibilityRole="header" style={type.title}>Créer un compte</Text>
      <Text style={[type.body, { color: colors.muted, marginBottom: space.lg }]}>Moins d’une minute.</Text>
      <Field label="Prénom et nom" value={displayName} onChangeText={setDisplayName} autoComplete="name" maxLength={60} />
      <Field
        label="Identifiant"
        value={username}
        onChangeText={(v) => setUsername(v.toLowerCase().replace(/\s/g, ''))}
        autoCapitalize="none"
        maxLength={30}
        error={unameState === 'invalid' ? '3 à 30 caractères : lettres minuscules, chiffres, point, tiret bas.' : unameState === 'taken' ? 'Cet identifiant est déjà pris.' : null}
        right={unameState === 'ok' ? <Text style={{ fontFamily: fonts.bold, fontSize: 13, color: colors.certifiedInk }}>✓ disponible</Text> : null}
      />
      <Field label="E-mail" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
      <Field label="Mot de passe" value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" />
      {password ? (
        <View style={{ marginTop: -6, marginBottom: space.md }} accessibilityLabel={`Mot de passe : ${STRENGTH[score]}`}>
          <View style={{ flexDirection: 'row', gap: 4 }}>
            {[0, 1, 2, 3].map((i) => <View key={i} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: i < score ? (score >= 3 ? colors.certified : colors.sun) : '#E7DED2' }} />)}
          </View>
          <Text style={[type.small, { color: score >= 3 ? colors.certifiedInk : colors.sunInk, fontFamily: fonts.semibold }]}>{STRENGTH[score]}</Text>
        </View>
      ) : null}
      <Text style={[type.small, { color: colors.muted, marginTop: space.sm }]}>Ta tranche d’âge (facultatif, privée, utilisée seulement pour des statistiques anonymes)</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: space.sm }}>
        {AGE_RANGES.map((r) => (
          <Chip key={r} label={r} selected={ageRange === r} onPress={() => setAgeRange(ageRange === r ? null : r)} />
        ))}
      </View>
      <Check checked={ageOk} onToggle={() => setAgeOk(!ageOk)}>J’ai 15 ans ou plus.</Check>
      <Check checked={termsOk} onToggle={() => setTermsOk(!termsOk)}>J’accepte les conditions d’utilisation et la politique de confidentialité.</Check>
      <ErrorText>{error}</ErrorText>
      <Button label="Continuer" onPress={submit} loading={loading} disabled={!valid} style={{ marginTop: space.md }} />
      <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center' }}>
        <Text style={type.body}>Déjà inscrit ?</Text>
        <Button label="Se connecter" variant="ghost" small onPress={() => router.replace('/sign-in')} />
      </View>
    </Screen>
  );
}
