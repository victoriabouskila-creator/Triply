import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Platform, Switch, Text, View } from 'react-native';
import { BackHeader } from '@/components/Header';
import { CharacterPicker } from '@/components/CharacterPicker';
import { MASCOT_NAME, isCharacterPath } from '@/lib/mascot';
import { openMascotGuide } from '@/components/MascotGuide';
import { AvatarCropper, type PickedPhoto } from '@/components/AvatarCropper';
import { Avatar, Button, Card, ErrorText, Field, Screen } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { myPhoneSettings, saveMyPhone, setFindable } from '@/lib/contacts';
import { PhotoError, cropToSquare, pickPhoto, removeAvatar, uploadAvatar, type PickSource, setCharacterAvatar } from '@/lib/photos';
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

  const [picked, setPicked] = useState<PickedPhoto | null>(null);
  // Numéro de téléphone (seule son empreinte est gardée) pour être retrouvé par ses contacts.
  const [phone, setPhone] = useState('');
  const [hasPhone, setHasPhone] = useState(false);
  const [findable, setFindableState] = useState(false);
  const [initialFindable, setInitialFindable] = useState(false);
  useEffect(() => {
    if (!profile) return;
    myPhoneSettings(profile.id).then((s) => { setHasPhone(s.hasPhone); setFindableState(s.findable); setInitialFindable(s.findable); }).catch(() => null);
  }, [profile?.id]);

  if (!profile) return null;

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
    if (!(await confirm(isCharacterPath(profile!.avatar_path) ? 'Retirer le personnage ?' : 'Supprimer la photo ?', 'Vos initiales seront affichées à la place.'))) return;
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
    try {
      if (phone.trim()) await saveMyPhone(phone, findable);
      else if (findable !== initialFindable) await setFindable(findable);
    } catch (e) { setError(e instanceof Error ? e.message : 'Numéro non enregistré.'); return; }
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
      confirmLabel="Enregistrer"
      onConfirm={async (crop) => {
        // Un seul geste : cadrer puis « Enregistrer » — la photo est recadrée, envoyée et affichée partout.
        if (!picked) return;
        try {
          const c = await cropToSquare(picked, crop);
          await uploadAvatar(profile!.id, c.base64, profile!.avatar_path);
          await refreshProfile();
        } catch (e) {
          setError(e instanceof Error ? e.message : 'Impossible d’enregistrer la photo.');
        } finally { setPicked(null); }
      }}
    />
    <Screen header={<BackHeader title="Modifier le profil" fallback="/profile" />}>
      <Card>
        <Text style={[type.label, { marginBottom: space.md }]}>Photo de profil</Text>
        <View style={{ alignItems: 'center', marginBottom: space.md }}>
          <Avatar path={profile.avatar_path} name={profile.display_name} size={120} />
        </View>
        <Button label="Choisir dans la galerie ou les fichiers" variant="secondary" onPress={() => choose('library')} />
        {Platform.OS !== 'web' ? <Button label="Prendre une photo" variant="secondary" onPress={() => choose('camera')} /> : null}
        {profile.avatar_path ? <Button label={isCharacterPath(profile.avatar_path) ? 'Retirer le personnage' : 'Supprimer la photo'} variant="ghost" onPress={deletePhoto} loading={busy === 'photo'} /> : null}
        <View style={{ marginTop: space.md }}>
          <CharacterPicker current={profile.avatar_path} busy={busy === 'photo'} onPick={async (path) => {
            setBusy('photo'); setError(null);
            try { await setCharacterAvatar(profile.id, path, profile.avatar_path); await refreshProfile(); }
            catch (e) { setError(e instanceof Error ? e.message : 'Erreur'); }
            finally { setBusy(null); }
          }} />
        </View>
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

      <Card>
        <Text style={type.label}>Mes contacts peuvent me trouver</Text>
        <Text style={[type.small, { marginBottom: space.sm }]}>
          Vos amis qui ont votre numéro vous verront dans leurs suggestions. Votre numéro n’est jamais affiché ni gardé en clair.
        </Text>
        <Field label={hasPhone ? 'Numéro enregistré ✓ (le remplacer)' : 'Mon numéro de téléphone'} value={phone} onChangeText={setPhone}
          keyboardType="phone-pad" autoComplete="tel" placeholder="06 12 34 56 78" maxLength={20} />
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={[type.body, { flex: 1 }]}>Me suggérer à mes contacts</Text>
          <Switch value={findable} onValueChange={setFindableState} disabled={!hasPhone && !phone.trim()}
            accessibilityLabel="Me suggérer à mes contacts" trackColor={{ true: colors.primary }} />
        </View>
        {hasPhone ? <Button label="Retirer mon numéro" variant="ghost" small onPress={async () => {
          try { await saveMyPhone(null, false); setHasPhone(false); setFindableState(false); setInitialFindable(false); } catch (e) { setError(e instanceof Error ? e.message : 'Erreur'); }
        }} /> : null}
      </Card>

      <ErrorText>{error}</ErrorText>
      <Button label="Enregistrer" onPress={save} loading={busy === 'save'} />
      <Button label={`Revoir la présentation avec ${MASCOT_NAME}`} variant="ghost" onPress={() => { router.replace('/'); setTimeout(openMascotGuide, 500); }} style={{ marginTop: space.lg }} />
      <Button label="Supprimer mon compte" variant="danger" onPress={deleteAccount} loading={busy === 'delete'} style={{ marginTop: space.xxl }} />
    </Screen>
    </>
  );
}
