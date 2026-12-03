import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, ScrollView, Text, View } from 'react-native';
import { BackHeader } from '@/components/Header';
import { Button, Card, Chip, ErrorText, Field, Screen } from '@/components/ui';
import { PhotoError, pickPhoto } from '@/lib/photos';
import { useAuth } from '@/lib/auth';
import { createPost, formatPost, MAX_POST_BODY, MAX_POST_PHOTOS, preparePostPhoto, type PreparedPhoto } from '@/lib/posts';
import { supabase } from '@/lib/supabase';
import { colors, space, type } from '@/lib/theme';
import type { Visibility } from '@/lib/types';

const VISIBILITY: { value: Visibility; label: string }[] = [
  { value: 'friends', label: 'Mes amis' },
  { value: 'public', label: 'Public' },
  { value: 'private', label: 'Moi seul' },
];

interface MyTrip { id: string; title: string }

// Rédiger un récit : texte, photos et voyage associé. Rien n'est publié sans une relecture et une confirmation explicite.
export default function NewPost() {
  const { session } = useAuth();
  const me = session?.user.id;
  const router = useRouter();

  const [body, setBody] = useState('');
  // Ouvert depuis « Votre avis » : le voyage est déjà choisi.
  const params = useLocalSearchParams<{ trip?: string }>();
  const [tripId, setTripId] = useState<string | null>(params.trip ?? null);
  const [visibility, setVisibility] = useState<Visibility>('friends');
  const [photos, setPhotos] = useState<PreparedPhoto[]>([]);
  const [myTrips, setMyTrips] = useState<MyTrip[]>([]);
  const [review, setReview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aiText, setAiText] = useState<string | null>(null);
  const [aiBusy, setAiBusy] = useState(false);

  useEffect(() => {
    if (!me) return;
    supabase.from('trips').select('id, title').eq('owner_id', me).order('created_at', { ascending: false }).limit(50)
      .then(({ data }) => setMyTrips((data as MyTrip[]) ?? []));
  }, [me]);

  const text = body.trim();
  const tripTitle = myTrips.find((t) => t.id === tripId)?.title ?? null;

  async function addPhoto() {
    setError(null);
    try {
      const picked = await pickPhoto('library');
      if (!picked) return;
      setBusy(true);
      const prepared = await preparePostPhoto(picked.uri);
      setPhotos((list) => [...list, prepared]);
    } catch (e) {
      setError(e instanceof PhotoError || e instanceof Error ? e.message : 'Photo impossible à ajouter.');
    } finally {
      setBusy(false);
    }
  }

  // Mise en forme par l'IA : une proposition à accepter ou refuser, le texte d'origine ne bouge pas tant qu'on ne l'accepte pas.
  async function formatWithAi() {
    setError(null); setAiText(null);
    setAiBusy(true);
    try {
      setAiText(await formatPost(text));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Mise en forme impossible.');
    } finally {
      setAiBusy(false);
    }
  }

  function goReview() {
    if (!text) { setError('Écrivez quelques mots avant de relire.'); return; }
    if (text.length > MAX_POST_BODY) { setError(`Le texte dépasse ${MAX_POST_BODY} caractères.`); return; }
    setError(null);
    setReview(true);
  }

  async function publish() {
    if (!me || busy) return;
    setBusy(true); setError(null);
    try {
      await createPost({ me, body: text, tripId, visibility, photos });
      if (router.canGoBack()) router.back(); else router.replace('/');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Publication impossible. Réessayez.');
      setBusy(false);
    }
  }

  if (review) {
    return (
      <Screen header={<BackHeader title="Relire le récit" />}>
        <Card>
          <Text style={[type.body, { marginBottom: space.md }]}>{text}</Text>
          {photos.length ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: space.md }}>
              {photos.map((p, i) => (
                <Image key={i} source={{ uri: `data:image/jpeg;base64,${p.base64}` }} accessibilityLabel={`Photo ${i + 1}`}
                  style={{ width: 120, height: 120, borderRadius: 12, marginRight: space.sm, backgroundColor: colors.chip }} />
              ))}
            </ScrollView>
          ) : null}
          <Text style={type.small}>Voyage : {tripTitle ?? 'aucun'}</Text>
          <Text style={type.small}>Visible par : {VISIBILITY.find((v) => v.value === visibility)?.label}</Text>
        </Card>
        <Text style={[type.small, { marginTop: space.md }]}>Vérifiez le texte : il sera publié tel quel, sous votre nom.</Text>
        {error ? <ErrorText>{error}</ErrorText> : null}
        <View style={{ gap: space.sm, marginTop: space.md }}>
          <Button label={busy ? 'Publication…' : 'Publier ce récit'} onPress={publish} disabled={busy} loading={busy} />
          <Button label="Modifier" variant="secondary" onPress={() => setReview(false)} disabled={busy} />
        </View>
      </Screen>
    );
  }

  return (
    <Screen header={<BackHeader title="Nouveau récit" />}>
      <Field
        label="Votre récit"
        hint="Racontez ce que vous avez vécu, vos bonnes adresses, vos conseils."
        value={body}
        onChangeText={setBody}
        placeholder="Trois jours à Lisbonne, un café incroyable près de l’Alfama…"
        multiline
        style={{ minHeight: 140, textAlignVertical: 'top' }}
        maxLength={MAX_POST_BODY}
        accessibilityLabel="Votre récit"
      />

      <View style={{ marginTop: space.sm }}>
        <Button label={aiBusy ? 'Mise en forme…' : 'Mettre en forme avec l’IA'} variant="secondary" small onPress={formatWithAi} disabled={text.length < 20 || aiBusy} />
      </View>
      {aiText ? (
        <Card>
          <Text style={[type.small, { marginBottom: space.sm }]}>Proposition de l’IA : elle ne change pas vos faits. Relisez-la avant de l’accepter.</Text>
          <Text style={type.body}>{aiText}</Text>
          <View style={{ flexDirection: 'row', gap: space.sm, marginTop: space.md }}>
            <Button label="Utiliser cette version" small onPress={() => { setBody(aiText); setAiText(null); }} />
            <Button label="Garder mon texte" variant="ghost" small onPress={() => setAiText(null)} />
          </View>
        </Card>
      ) : null}

      <Text style={[type.label, { marginTop: space.md }]}>Photos ({photos.length}/{MAX_POST_PHOTOS})</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: space.sm }}>
        {photos.map((p, i) => (
          <View key={i} style={{ marginRight: space.sm }}>
            <Image source={{ uri: `data:image/jpeg;base64,${p.base64}` }} accessibilityLabel={`Photo ${i + 1}`}
              style={{ width: 96, height: 96, borderRadius: 12, backgroundColor: colors.chip }} />
            <View style={{ marginTop: 4 }}>
              <Button label="Retirer" variant="ghost" small onPress={() => setPhotos((list) => list.filter((_, j) => j !== i))} />
            </View>
          </View>
        ))}
        {photos.length < MAX_POST_PHOTOS ? (
          <View style={{ width: 96 }}>
            <Button label="Ajouter" icon="image-outline" variant="secondary" small onPress={addPhoto} disabled={busy} />
          </View>
        ) : null}
      </ScrollView>

      {myTrips.length ? (
        <>
          <Text style={[type.label, { marginTop: space.md }]}>Voyage associé (facultatif)</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: space.sm }}>
            <Chip label="Aucun" selected={tripId === null} onPress={() => setTripId(null)} />
            {myTrips.map((t) => (
              <Chip key={t.id} label={t.title} selected={tripId === t.id} onPress={() => setTripId(t.id)} />
            ))}
          </View>
        </>
      ) : null}

      <Text style={[type.label, { marginTop: space.md }]}>Qui peut voir ce récit ?</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: space.sm }}>
        {VISIBILITY.map((v) => (
          <Chip key={v.value} label={v.label} selected={visibility === v.value} onPress={() => setVisibility(v.value)} />
        ))}
      </View>

      {error ? <ErrorText>{error}</ErrorText> : null}
      <View style={{ marginTop: space.lg }}>
        <Button label="Relire avant de publier" onPress={goReview} disabled={!text || busy} />
      </View>
    </Screen>
  );
}
