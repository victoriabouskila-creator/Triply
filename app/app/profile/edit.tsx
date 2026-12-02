import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform, Switch, Text, View } from 'react-native';
import { BackHeader } from '@/components/Header';
import { AvatarCropper, type PickedPhoto } from '@/components/AvatarCropper';
import { Avatar, Button, Card, ErrorText, Field, Screen } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { PhotoError, cropToSquare, pickPhoto, removeAvatar, uploadAvatar, type PickSource } from '@/lib/photos';
import { supabase } from '@/lib/supabase';
import { colors, space, type } from '@/lib/theme';

const USERNAME_RE = /^[a-z0-9_.]{3,30}$/;

function confirm(title: string, message: string): Promise<boolean> {
  if (Platform.OS === 'web') return Promise.resolve(window.confirm(`${title}\n\n${message}`));
  return new Promise((res) =>
    Alert.alert(title, message, [
      { text: 'Annuler', style: 'cancel', onPress: () => res(false) },
      { text: 'Confirmer', style: 'destructive', onPress: () => res(true) },
    ]),
  );
}

export default function EditProfile() {
  const { profile, refreshProfile, signOut } = useAuth();
  const router = useRouter();
  const [displayName, setDisplayName] = useState(profile?.display_name ?? '');
  const [username, setUsername] = useState(profile?.username ?? '');
  const [bio, setBio] = useState(profile?.bio ?? '');
  const [isPrivate, setIsPrivate] = useState(profile?.is_private ?? false);
  const [preview, setPreview] = useState<{ uri: string; base64: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!profile) return null;

  const [picked, setPicked] = useState<PickedPhoto | null>(null);

  async function choose(source: PickSource) {
    setError(null);
    try {
      const p = await pickPhoto(source);
      // Laisse le sélecteur natif se refermer avant d'ouvrir le cadrage (sinon iOS peut ne pas afficher l'écran).
      if (p) { await new Promise((r) => setTimeout(r, 400)); setPicked(p); }
    } catch (e) {
      setError(e instanceof PhotoError ? e.message : 'Impossible d’ouvrir les photos.');
    }
  }

  async function savePhoto() {
    if (!preview) return;
    setBusy('photo'); setError(null);
    try {
      await uploadAvatar(profile!.id, preview.base64, profile!.avatar_path);
      setPreview(null);
      await refreshProfile();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erreur');
    } finally { setBusy(null); }
  }

  async function deletePhoto() {
    if (!(await confirm('Supprimer la photo ?', 'Vos initiales seront affichées à la place.'))) return;
    setBusy('photo');
    try { await removeAvatar(profile!.id, profile!.avatar_path); await refreshProfile(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Erreur'); }
    finally { setBusy(null); }
  }

  async function save() {
    const uname = username.trim().toLowerCase();
    if (!displayName.trim()) { setError('Le nom affiché est obligatoire.'); return; }
    if (!USERNAME_RE.test(uname)) { setError('Identifiant invalide (3 à 30 caractères : a-z, 0-9, point, tiret bas).'); return; }
    setBusy('save'); setError(null);
    const { error } = await supabase.from('profiles')
      .update({ display_name: displayName.trim(), username: uname, bio: bio.trim() || null, is_private: isPrivate })
      .eq('id', profile!.id);
    setBusy(null);
    if (error) { setError(error.code === '23505' ? 'Cet identifiant est déjà pris.' : error.message); return; }
    await refreshProfile();
    router.back();
  }

  async function deleteAccount() {
    const ok = await confirm(
      'Supprimer définitivement le compte ?',
      'Tous vos voyages, publications, photos et tableaux seront effacés. Cette action est irréversible.',
    );
    if (!ok) return;
    setBusy('delete');
    const { error } = await supabase.functions.invoke('delete-account', { method: 'POST' });
    setBusy(null);
    if (error) { setError('Suppression impossible pour le moment : ' + error.message); return; }
    await signOut();
  }

  return (
    <>
    <AvatarCropper
      photo={picked}
      onCancel={() => setPicked(null)}
      onConfirm={async (crop) => {
        if (!picked) return;
        try { setPreview(await cropToSquare(picked, crop)); }
        catch (e) { setError(e instanceof Error ? e.message : 'Impossible de préparer la photo.'); }
        finally { setPicked(null); }
      }}
    />
    <Screen header={<BackHeader title="Modifier le profil" fallback="/profile" />}>
      <Card>
        <Text style={[type.label, { marginBottom: space.md }]}>Photo de profil</Text>
        <View style={{ alignItems: 'center', marginBottom: space.md }}>
          {preview ? (
            <Image source={{ uri: preview.uri }} style={{ width: 120, height: 120, borderRadius: 60 }} accessibilityLabel="Aperçu de la nouvelle photo" />
          ) : (
            <Avatar path={profile.avatar_path} name={profile.display_name} size={120} />
          )}
        </View>
        {preview ? (
          <>
            <Text style={[type.small, { textAlign: 'center' }]}>Aperçu de la nouvelle photo</Text>
            <Button label="Enregistrer la photo" onPress={savePhoto} loading={busy === 'photo'} />
            <Button label="Annuler" variant="ghost" onPress={() => setPreview(null)} />
          </>
        ) : (
          <>
            <Button label="Choisir dans la galerie ou les fichiers" variant="secondary" onPress={() => choose('library')} />
            {Platform.OS !== 'web' ? <Button label="Prendre une photo" variant="secondary" onPress={() => choose('camera')} /> : null}
            {profile.avatar_path ? <Button label="Supprimer la photo" variant="ghost" onPress={deletePhoto} loading={busy === 'photo'} /> : null}
          </>
        )}
      </Card>

      <Field label="Nom affiché" value={displayName} onChangeText={setDisplayName} maxLength={60} />
      <Field label="Identifiant" value={username} onChangeText={(v) => setUsername(v.toLowerCase())} autoCapitalize="none" maxLength={30} />
      <Field label="Biographie" value={bio} onChangeText={setBio} multiline maxLength={300} hint={`${bio.length}/300`} />

      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View style={{ flex: 1, paddingRight: space.md }}>
            <Text style={type.label}>Profil privé</Text>
            <Text style={type.small}>
              Vos voyages publics ne seront visibles que par vos amis et les abonnés que vous acceptez.
            </Text>
          </View>
          <Switch value={isPrivate} onValueChange={setIsPrivate} accessibilityLabel="Profil privé" trackColor={{ true: colors.primary }} />
        </View>
      </Card>

      <ErrorText>{error}</ErrorText>
      <Button label="Enregistrer" onPress={save} loading={busy === 'save'} />
      <Button label="Supprimer mon compte" variant="danger" onPress={deleteAccount} loading={busy === 'delete'} style={{ marginTop: space.xxl }} />
    </Screen>
    </>
  );
}
