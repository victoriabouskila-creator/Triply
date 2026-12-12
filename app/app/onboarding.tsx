import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { Steps } from '@/components/Form';
import { BackHeader } from '@/components/Header';
import { AvatarCropper, type PickedPhoto } from '@/components/AvatarCropper';
import { Avatar, Button, ErrorText, Field, Screen } from '@/components/ui';
import { onboarding, useAuth } from '@/lib/auth';
import { PhotoError, cropToSquare, pickPhoto, setCharacterAvatar, uploadAvatar } from '@/lib/photos';
import { CharacterPicker } from '@/components/CharacterPicker';
import { supabase } from '@/lib/supabase';
import { colors, radius, space, type, fieldShadow, shadowLift } from '@/lib/theme';

function Choice({ selected, title, text, onPress }: { selected: boolean; title: string; text: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ checked: selected }} onPress={onPress}
      style={{ flexDirection: 'row', gap: 12, backgroundColor: colors.card, borderRadius: radius.lg, padding: 14, ...(selected ? shadowLift : fieldShadow), marginBottom: 8 }}>
      <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: selected ? 6 : 2, borderColor: selected ? colors.primary : '#9AA2B5', marginTop: 1 }} />
      <View style={{ flex: 1 }}>
        <Text style={type.strong}>{title}</Text>
        <Text style={[type.small, { marginTop: 2 }]}>{text}</Text>
      </View>
    </Pressable>
  );
}

// Étape 2 de l'inscription : photo, bio, profil public ou privé.
export default function Onboarding() {
  const { profile, refreshProfile } = useAuth();
  const router = useRouter();
  const [bio, setBio] = useState('');
  const [isPrivate, setIsPrivate] = useState(false);
  const [preview, setPreview] = useState<{ uri: string; base64: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [picked, setPicked] = useState<PickedPhoto | null>(null);
  const [perso, setPerso] = useState<string | null>(null);

  async function choosePhoto() {
    setError(null);
    try { const p = await pickPhoto('library'); if (p) { await new Promise((r) => setTimeout(r, 400)); setPicked(p); } }
    catch (e) { setError(e instanceof PhotoError ? e.message : 'Impossible d’ouvrir les photos.'); }
  }

  async function finish(next: '/friends' | '/') {
    if (!profile) return;
    setBusy(true); setError(null);
    try {
      if (preview) await uploadAvatar(profile.id, preview.base64, profile.avatar_path);
      else if (perso) await setCharacterAvatar(profile.id, perso, profile.avatar_path);
      const { error } = await supabase.from('profiles').update({ bio: bio.trim() || null, is_private: isPrivate }).eq('id', profile.id);
      if (error) throw new Error(error.message);
      await refreshProfile();
      onboarding.pending = false;
      router.replace(next);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erreur');
    } finally { setBusy(false); }
  }

  return (
    <>
    <AvatarCropper
      photo={picked}
      onCancel={() => setPicked(null)}
      onConfirm={async (crop) => {
        if (!picked) return;
        try { setPreview(await cropToSquare(picked, crop)); setPerso(null); }
        catch (e) { setError(e instanceof Error ? e.message : 'Impossible de préparer la photo.'); }
        finally { setPicked(null); }
      }}
    />
    <Screen header={<><BackHeader subtitle="Étape 2 sur 2" /><Steps current={2} total={2} /></>} bottomPad={40}>
      <Text accessibilityRole="header" style={type.title}>Votre profil de voyageur</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16, marginVertical: space.lg }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Ajouter une photo de profil" onPress={choosePhoto}>
          {preview ? <Image source={{ uri: preview.uri }} style={{ width: 92, height: 92, borderRadius: 46 }} /> : <Avatar path={perso ?? profile?.avatar_path} name={profile?.display_name ?? '?'} size={92} />}
          <View style={{ position: 'absolute', right: -2, bottom: -2, width: 38, height: 38, borderRadius: 19, backgroundColor: colors.primary, borderWidth: 3, borderColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="camera" size={18} color="#FFFFFF" />
          </View>
        </Pressable>
        <Text style={[type.small, { flex: 1, fontSize: 14 }]}>
          {Platform.OS === 'web' ? 'Choisissez une photo sur votre ordinateur.' : 'Choisissez une photo : vous pourrez la recadrer et zoomer.'}
        </Text>
      </View>
      <View style={{ marginBottom: space.lg }}>
        <CharacterPicker current={preview ? null : perso} onPick={(p) => { setPerso(p); setPreview(null); }} />
      </View>
      <Field label="Biographie (facultatif)" value={bio} onChangeText={setBio} multiline maxLength={300} placeholder="Brunchs, rooftops et road trips…" />
      <Text style={[type.label, { marginTop: space.sm, marginBottom: space.sm }]}>Qui peut voir votre profil ?</Text>
      <View accessibilityRole="radiogroup">
        <Choice selected={!isPrivate} onPress={() => setIsPrivate(false)} title="Public" text="Tout le monde peut vous suivre et voir vos carnets publics." />
        <Choice selected={isPrivate} onPress={() => setIsPrivate(true)} title="Privé" text="Vous acceptez chaque abonné. Vos amis voient toujours vos carnets « Amis »." />
      </View>
      <Text style={[type.small, { marginBottom: space.lg }]}>Chaque carnet garde son propre réglage : public, amis ou privé.</Text>
      <ErrorText>{error}</ErrorText>
      <Button label="Trouver mes amis" onPress={() => finish('/friends')} loading={busy} />
      <Button label="Plus tard" variant="ghost" onPress={() => finish('/')} disabled={busy} />
    </Screen>
    </>
  );
}
