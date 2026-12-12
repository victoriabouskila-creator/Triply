import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { type ReactNode, useRef, useState } from 'react';
import { type NativeScrollEvent, type NativeSyntheticEvent, Platform, Pressable, ScrollView, View } from 'react-native';
import { colors } from '@/lib/theme';
import type { Trip } from '@/lib/types';
import { Scene, sceneFor } from './Scene';

// Couverture d'un voyage qu'on fait défiler : l'image FriendTrip (sauf si le voyageur l'a retirée) puis ses photos.
// Les textes posés dessus (titre, auteur) restent fixes pendant le défilement.
export function TripGallery({ trip, photos, radius = 0, ratio = 4 / 3, overlay, onPressPhoto }: {
  trip: Trip; photos: { id: string; url?: string }[]; radius?: number; ratio?: number;
  overlay?: ReactNode; onPressPhoto?: (index: number) => void;
}) {
  const [width, setWidth] = useState(0);
  const [page, setPage] = useState(0);
  const scroller = useRef<{ scrollTo: (o: { x: number; animated?: boolean }) => void } | null>(null);
  const stops = (trip.trip_stops ?? []).slice().sort((a, b) => a.position - b.position);
  const showScene = !trip.hide_scene || photos.length === 0;
  const slides: ({ kind: 'scene' } | { kind: 'photo'; id: string; url?: string; index: number })[] = [
    ...(showScene ? [{ kind: 'scene' as const }] : []),
    ...photos.map((p, index) => ({ kind: 'photo' as const, id: p.id, url: p.url, index })),
  ];
  const go = (to: number) => {
    const n = Math.max(0, Math.min(slides.length - 1, to));
    scroller.current?.scrollTo({ x: n * width, animated: true });
    setPage(n);
  };
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (width) setPage(Math.round(e.nativeEvent.contentOffset.x / width));
  };

  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={{ width: '100%', aspectRatio: ratio, borderRadius: radius, overflow: 'hidden', backgroundColor: colors.chip }}>
      {width ? (
        <ScrollView ref={scroller as never} horizontal pagingEnabled showsHorizontalScrollIndicator={false} onScroll={onScroll} scrollEventThrottle={32}
          accessibilityLabel={slides.length > 1 ? `Photos du voyage, ${slides.length} images : faites glisser` : undefined}>
          {slides.map((s) => (
            <View key={s.kind === 'scene' ? 'scene' : s.id} style={{ width, height: width / ratio }}>
              {s.kind === 'scene' ? (
                <Scene scene={sceneFor(stops[0]?.label ?? trip.title, stops[0]?.country_code)} height={width / ratio} ratio={ratio} title={stops[0]?.label ?? trip.title} fallbackSeed={trip.id} />
              ) : (
                <Pressable disabled={!onPressPhoto} onPress={() => onPressPhoto?.(s.index)} accessibilityRole={onPressPhoto ? 'button' : 'image'}
                  accessibilityLabel={`Photo ${s.index + 1} du voyage`} style={{ flex: 1 }}>
                  <Image source={s.url ? { uri: s.url } : undefined} style={{ width: '100%', height: '100%' }} contentFit="cover" transition={150} />
                </Pressable>
              )}
            </View>
          ))}
        </ScrollView>
      ) : null}

      <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }}>{overlay}</View>

      {slides.length > 1 ? (
        <>
          <View pointerEvents="none" style={{ position: 'absolute', top: 12, right: 12, flexDirection: 'row', gap: 5, backgroundColor: 'rgba(20,33,61,.45)', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 6 }}>
            {slides.slice(0, 8).map((_, i) => (
              <View key={i} style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: i === Math.min(page, 7) ? '#FFFFFF' : 'rgba(255,255,255,.45)' }} />
            ))}
          </View>
          {Platform.OS === 'web' ? (
            <>
              {page > 0 ? <Arrow side="left" onPress={() => go(page - 1)} /> : null}
              {page < slides.length - 1 ? <Arrow side="right" onPress={() => go(page + 1)} /> : null}
            </>
          ) : null}
        </>
      ) : null}
    </View>
  );
}

// Sur ordinateur on ne peut pas « glisser » au doigt : de petites flèches font défiler.
function Arrow({ side, onPress }: { side: 'left' | 'right'; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={side === 'left' ? 'Photo précédente' : 'Photo suivante'}
      onPress={(e) => { e.preventDefault?.(); e.stopPropagation?.(); onPress(); }}
      style={{ position: 'absolute', top: '42%', [side]: 10, width: 34, height: 34, borderRadius: 17, backgroundColor: 'rgba(255,255,255,.9)', alignItems: 'center', justifyContent: 'center',
        boxShadow: '0 2px 8px rgba(20,33,61,0.2)' }}>
      <Ionicons name={side === 'left' ? 'chevron-back' : 'chevron-forward'} size={20} color={colors.ink} />
    </Pressable>
  );
}
