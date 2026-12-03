import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { BackHeader } from '@/components/Header';
import { Button, Card, Chip, ErrorText, Field, Screen } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { pickStoryMedia, publishStory, STORY_MAX_SECONDS, StoryError, type PickedMedia } from '@/lib/stories';
import { supabase } from '@/lib/supabase';
import { colors, radius, space, type } from '@/lib/theme';
import { tripPhase, type Trip } from '@/lib/types';

// Nouvelle story : une vidéo (30 s max) ou une photo, le lieu, un petit texte. Visible 24 h.
interface MyTrip extends Pick<Trip, 'id' | 'title' | 'status' | 'kind' | 'start_date' | 'end_date'> {
  trip_stops: { label: string; country_code: string | null; position: number }[];
}

export default function NewStory() {
  const { session } = useAuth();
  const me = session?.user.id;
  const router = useRouter();
  const [media, setMedia] = useState<PickedMedia | null>(null);
  const [trips, setTrips] = useState<MyTrip[]>([]);
  const [tripId, setTripId] = useState<string | null>(null);
  const [placeIdeas, setPlaceIdeas] = useState<string[]>([]);
  const [place, setPlace] = useState('');
  const [caption, setCaption] = useState('');
  const [visibility, setVisibility] = useState<'friends' | 'public'>('friends');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Mes voyages : celui en cours est choisi d'office, ses lieux sont proposés.
  useEffect(() => {
    if (!me) return;
    supabase.from('trips').select('id, title, status, kind, start_date, end_date, trip_stops(label, country_code, position)')
      .eq('owner_id', me).neq('status', 'draft').order('start_date', { ascending: false, nullsFirst: false }).limit(12)
      .then(({ data }) => {
        const list = (data ?? []) as unknown as MyTrip[];
        setTrips(list);
        const current = list.find((t) => tripPhase(t) === 'ongoing');
        if (current) setTripId(current.id);
      });
  }, [me]);
  useEffect(() => {
    if (!tripId) { setPlaceIdeas([]); return; }
    const t = trips.find((x) => x.id === tripId);
    supabase.from('activities').select('title, place_hint, places(name)').eq('trip_id', tripId).limit(60).then(({ data }) => {
      const names = ((data ?? []) as unknown as { title: string; place_hint: string | null; places: { name: string } | null }[])
        .map((a) => a.places?.name ?? (a.place_hint && a.place_hint !== '-' ? a.place_hint.split(' | ')[0] : null))
        .filter((n): n is string => !!n);
      const cities = (t?.trip_stops ?? []).slice().sort((a, b) => a.position - b.position).map((s) => s.label);
      setPlaceIdeas([...new Set([...cities, ...names])].slice(0, 14));
    });
  }, [tripId, trips]);

  async function choose(source: 'library' | 'camera') {
    setError(null);
    try { const m = await pickStoryMedia(source); if (m) setMedia(m); }
    catch (e) { setError(e instanceof StoryError ? e.message : 'Impossible d’ouvrir la vidéo ou la photo.'); }
  }

  async function publish() {
    if (!me || !media || busy) return;
    if (!place.trim()) { setError('Indiquez le lieu : c’est ce qui aide vos amis à le retrouver.'); return; }
    setBusy(true); setError(null);
    const trip = trips.find((t) => t.id === tripId);
    const stop = trip?.trip_stops.find((s) => place.toLowerCase().includes(s.label.toLowerCase())) ?? trip?.trip_stops[0];
    try {
      await publishStory(me, media, {
        caption, placeName: place, placeAddress: stop && !place.toLowerCase().includes(stop.label.toLowerCase()) ? stop.label : null,
        countryCode: stop?.country_code ?? null, tripId, visibility,
      });
      router.replace({ pathname: '/story/[id]', params: { id: me } });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'La story n’a pas pu être publiée.');
      setBusy(false);
    }
  }

  return (
    <Screen header={<BackHeader title="Nouvelle story" subtitle="Visible 24 heures" fallback="/" />}>
      {media ? (
        <View style={{ alignItems: 'center', marginBottom: space.md }}>
          <View style={{ width: '62%', aspectRatio: 9 / 16, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: '#000' }}>
            {media.type === 'video' ? <Preview uri={media.uri} /> : <Image source={{ uri: media.uri }} style={{ flex: 1 }} contentFit="cover" />}
          </View>
          <Button label="Changer" variant="ghost" small onPress={() => choose('library')} />
        </View>
      ) : (
        <Card>
          <Text style={type.h2}>Votre vidéo de vacances</Text>
          <Text style={[type.small, { marginTop: 2 }]}>Une vidéo de {STORY_MAX_SECONDS} secondes maximum, ou une photo.</Text>
          <Button label="Choisir dans mes vidéos et photos" icon="images-outline" onPress={() => choose('library')} style={{ marginTop: space.md }} />
          <Button label="Filmer maintenant" icon="videocam-outline" variant="secondary" onPress={() => choose('camera')} style={{ marginTop: space.sm }} />
        </Card>
      )}

      {media ? (
        <>
          {trips.length ? (
            <View style={{ marginBottom: space.sm }}>
              <Text style={[type.label, { marginBottom: space.xs }]}>Voyage</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                <Chip label="Aucun" selected={!tripId} onPress={() => setTripId(null)} />
                {trips.slice(0, 6).map((t) => <Chip key={t.id} label={t.title} selected={tripId === t.id} onPress={() => setTripId(t.id)} />)}
              </View>
            </View>
          ) : null}
          <Field label="📍 Lieu" value={place} onChangeText={setPlace} maxLength={120} placeholder="Ex. : Fontaine de Trevi, Rome" />
          {placeIdeas.length ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: -space.sm, marginBottom: space.md }}>
              {placeIdeas.map((p) => <Chip key={p} label={p} selected={place === p} onPress={() => setPlace(p)} />)}
            </View>
          ) : null}
          <Field label="Un mot (facultatif)" value={caption} onChangeText={setCaption} maxLength={200} placeholder="Coucher de soleil incroyable ✨" />
          <Text style={[type.label, { marginBottom: space.xs }]}>Qui peut la voir ?</Text>
          <View style={{ flexDirection: 'row', marginBottom: space.md }}>
            <Chip label="Mes amis" selected={visibility === 'friends'} onPress={() => setVisibility('friends')} />
            <Chip label="Tout le monde" selected={visibility === 'public'} onPress={() => setVisibility('public')} />
          </View>
          {error ? <ErrorText>{error}</ErrorText> : null}
          <Button label={busy ? 'Envoi de la story…' : 'Publier la story'} loading={busy} onPress={publish} />
          <Text style={[type.small, { marginTop: space.sm, color: colors.muted }]}>Elle disparaît automatiquement au bout de 24 heures.</Text>
        </>
      ) : error ? <ErrorText>{error}</ErrorText> : null}
    </Screen>
  );
}

function Preview({ uri }: { uri: string }) {
  const player = useVideoPlayer(uri, (p) => { p.loop = true; p.muted = true; p.play(); });
  return <VideoView player={player} style={{ flex: 1 }} contentFit="cover" nativeControls={false} />;
}
