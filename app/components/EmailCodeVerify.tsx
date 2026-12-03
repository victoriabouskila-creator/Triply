import { useEffect, useState } from 'react';
import { Text } from 'react-native';
import { Button, ErrorText, Field } from '@/components/ui';
import { siteUrl } from '@/lib/links';
import { supabase } from '@/lib/supabase';
import { colors, space, type } from '@/lib/theme';

// Confirmation de l'adresse e-mail par code : la personne tape le code reçu au lieu de cliquer sur un lien.
// Aucun lien à ouvrir, donc rien que les pare-feu d'entreprise ou les filtres de messagerie puissent bloquer.
export function EmailCodeVerify({ email }: { email: string }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [wait, setWait] = useState(0);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const digits = code.replace(/\D/g, '');
  const ready = digits.length >= 6 && digits.length <= 8;

  async function verify() {
    setError(null); setInfo(null); setBusy(true);
    const { error: e } = await supabase.auth.verifyOtp({ email: email.trim(), token: digits, type: 'signup' });
    setBusy(false);
    if (e) {
      setError(/expired|invalid/i.test(e.message)
        ? 'Code incorrect ou expiré. Vérifiez le dernier e-mail reçu, ou demandez un nouveau code.'
        : 'La vérification a échoué. Réessayez dans un instant.');
      return;
    }
    // La session est ouverte : l'appli passe automatiquement à la suite (profil, accueil).
  }

  async function resend() {
    setError(null); setInfo(null);
    const { error: e } = await supabase.auth.resend({ type: 'signup', email: email.trim(), options: { emailRedirectTo: siteUrl() } });
    if (e) {
      setError(/rate limit/i.test(e.message) ? 'Trop d’envois. Réessayez dans quelques minutes.' : 'Le code n’a pas pu être renvoyé. Réessayez plus tard.');
      return;
    }
    setInfo('Un nouveau code a été envoyé. Pensez aux courriers indésirables.');
    setWait(60);
  }

  return (
    <>
      <Field
        label="Code reçu par e-mail"
        value={code}
        onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 8))}
        placeholder="123456"
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="one-time-code"
        maxLength={8}
        returnKeyType="done"
        onSubmitEditing={() => { if (ready) verify(); }}
      />
      <ErrorText>{error}</ErrorText>
      <Button label="Valider le code" onPress={verify} loading={busy} disabled={!ready} />
      <Button
        label={wait > 0 ? `Renvoyer un code (${wait} s)` : 'Renvoyer un code'}
        variant="secondary"
        onPress={resend}
        disabled={wait > 0}
        style={{ marginTop: space.sm }}
      />
      {info ? <Text style={[type.small, { marginTop: space.sm, color: colors.muted }]}>{info}</Text> : null}
    </>
  );
}
