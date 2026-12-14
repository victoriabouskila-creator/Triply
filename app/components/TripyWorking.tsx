import { Image } from 'expo-image';
import { useEffect, useRef } from 'react';
import { Animated, Easing, Modal, Platform, Pressable, Text, View } from 'react-native';
import { MASCOT, MASCOT_NAME } from '@/lib/mascot';
import { colors, fonts, radius, space, type } from '@/lib/theme';

/** Tripy qui marche pendant une action un peu longue (lecture des photos, création du voyage…). */
export function TripyWorking({ visible, title, detail, onCancel }: { visible: boolean; title: string; detail?: string; onCancel?: () => void }) {
  const walk = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!visible) return;
    const loop = Animated.loop(Animated.timing(walk, { toValue: 1, duration: 900, easing: Easing.linear, useNativeDriver: Platform.OS !== 'web' }));
    loop.start();
    return () => loop.stop();
  }, [visible, walk]);
  // Petit rebond à chaque pas, et une légère bascule gauche-droite.
  const y = walk.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: [0, -10, 0, -10, 0] });
  const r = walk.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: ['-4deg', '0deg', '4deg', '0deg', '-4deg'] });
  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: 'rgba(20,33,61,0.45)', alignItems: 'center', justifyContent: 'center', padding: space.lg }}>
        <View accessibilityLiveRegion="polite" style={{ backgroundColor: colors.card, borderRadius: radius.lg, padding: space.lg, alignItems: 'center', width: '100%', maxWidth: 360 }}>
          <Animated.View style={{ transform: [{ translateY: y }, { rotate: r }] }}>
            <Image source={MASCOT.marche} style={{ width: 140, height: 140 }} contentFit="contain" accessibilityLabel={MASCOT_NAME} />
          </Animated.View>
          <Text style={{ fontFamily: fonts.bold, fontSize: 18, color: colors.ink, textAlign: 'center', marginTop: space.sm }}>{title}</Text>
          <Text style={[type.small, { textAlign: 'center', marginTop: 4 }]}>Cette action peut prendre quelques secondes.</Text>
          {detail ? <Text style={[type.small, { textAlign: 'center', marginTop: space.sm, color: colors.ink }]}>{detail}</Text> : null}
          {onCancel ? (
            <Pressable accessibilityRole="button" onPress={onCancel} hitSlop={8} style={{ minHeight: 44, justifyContent: 'center', marginTop: space.sm }}>
              <Text style={{ fontFamily: fonts.semibold, fontSize: 15, color: colors.lagoonDark }}>Annuler</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}
