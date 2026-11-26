import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Text } from 'react-native';
import { Button, ErrorText, Field, Screen } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { colors, space, type } from '@/lib/theme';

// Ouvert depuis le lien reçu par e-mail : la session de récupération est déjà active.
export default function ResetPassword() {
  const { session } = useAuth();
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function save() {
    setError(null); setLoading(true);
    const { error } = await supabase.auth.updateUser({ password });
    setLoading(false);
    if (error) setError(error.message); else router.replace('/');
  }

  if (!session) {
    return (
      <Screen title="Lien expiré">
        <Text style={type.body}>Ce lien n’est plus valable. Demandez un nouveau lien depuis l’écran de connexion.</Text>
        <Button label="Retour à la connexion" onPress={() => router.replace('/sign-in')} style={{ marginTop: space.xl }} />
      </Screen>
    );
  }
  return (
    <Screen title="Nouveau mot de passe">
      <Text style={[type.body, { color: colors.muted, marginBottom: space.lg }]}>Choisissez un nouveau mot de passe (8 caractères minimum).</Text>
      <Field label="Nouveau mot de passe" value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" />
      <ErrorText>{error}</ErrorText>
      <Button label="Enregistrer" onPress={save} loading={loading} disabled={password.length < 8} />
    </Screen>
  );
}
