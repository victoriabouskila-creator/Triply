import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text } from 'react-native';
import { Button, ErrorText, Field } from '@/components/ui';
import { recovery } from '@/lib/auth';
import { resetRedirect } from '@/lib/links';
import { supabase } from '@/lib/supabase';
import { colors, space, type } from '@/lib/theme';

// Mot de passe oublié par code : la personne tape le code reçu et son nouveau mot de passe, sans lien à ouvrir.
export function PasswordResetCode({ email, onCancel }: { email: string; onCancel: () => void }) {
  const router = useRouter();
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [wait, setWait] = useState(60);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const digits = code.replace(/\D/g, '');
  const ready = digits.length >= 6 && digits.length <= 8 && password.length >= 8;

  async function save() {
    setError(null); setInfo(null); setBusy(true);
    recovery.pending = true;
    const { error: e1 } = await supabase.auth.verifyOtp({ email: email.trim(), token: digits, type: 'recovery' });
    if (e1) {
      recovery.pending = false; setBusy(false);
      setError(/expired|invalid/i.test(e1.message)
        ? 'Code incorrect ou expiré. Vérifiez le dernier e-mail reçu, ou demandez un nouveau code.'
        : 'La vérification a échoué. Réessayez dans un instant.');
      return;
    }
    const { error: e2 } = await supabase.auth.updateUser({ password });
    recovery.pending = false; setBusy(false);
    // Code accepté mais mot de passe refusé : la session est ouverte, on termine sur l'écran dédié.
    if (e2) { router.replace('/reset-password'); return; }
    router.replace('/');
  }

  async function resend() {
    setError(null); setInfo(null);
    const { error: e } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: resetRedirect() });
    if (e) {
      setError(/rate limit/i.test(e.message) ? 'Trop d’envois. Réessayez dans quelques minutes.' : 'Le code n’a pas pu être renvoyé. Réessayez plus tard.');
      return;
    }
    setInfo('Un nouveau code a été envoyé. Pensez aux courriers indésirables.');
    setWait(60);
  }

  return (
    <>
      <Text style={[type.body, { marginBottom: space.sm }]}>
        Si un compte existe pour {email.trim()}, un code vient d’être envoyé. Tapez-le avec votre nouveau mot de passe.
      </Text>
      <Field
        label="Code reçu par e-mail"
        value={code}
        onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 8))}
        placeholder="123456"
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="one-time-code"
        maxLength={8}
      />
      <Field label="Nouveau mot de passe" value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" textContentType="newPassword"
        hint="8 caractères minimum." />
      <ErrorText>{error}</ErrorText>
      <Button label="Changer mon mot de passe" onPress={save} loading={busy} disabled={!ready} />
      <Button label={wait > 0 ? `Renvoyer un code (${wait} s)` : 'Renvoyer un code'} variant="secondary" onPress={resend} disabled={wait > 0} style={{ marginTop: space.sm }} />
      {info ? <Text style={[type.small, { marginTop: space.sm, color: colors.muted }]}>{info}</Text> : null}
      <Button label="Annuler" variant="ghost" onPress={onCancel} />
    </>
  );
}
