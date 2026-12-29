import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { fonts } from '@/lib/theme';

// Affichage plein écran des photos, on fait défiler de gauche à droite.
export function PhotoViewer({ photos, start, onClose, onMakeFirst, onDelete }: { photos: { url?: string }[]; start: number | null; onClose: () => void; onMakeFirst?: (index: number) => void; onDelete?: (index: number) => void }) {
  const { width, height } = useWindowDimensions();
  const [cur, setCur] = useState<number | null>(null);
  if (start == null) return null;
  const at = cur ?? start;
  return (
    <Modal visible animationType="fade" onRequestClose={onClose} transparent>
      <View style={{ flex: 1, backgroundColor: '#0B0F1A' }}>
        <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} contentOffset={{ x: start * width, y: 0 }} scrollEventThrottle={32}
          onScroll={(e) => setCur(Math.round(e.nativeEvent.contentOffset.x / width))}>
          {photos.map((p, i) => (
            <View key={i} style={{ width, height, alignItems: 'center', justifyContent: 'center' }}>
              <Image source={p.url ? { uri: p.url } : undefined} style={{ width, height: height * 0.8 }} contentFit="contain" accessibilityLabel={`Photo ${i + 1} sur ${photos.length}`} />
            </View>
          ))}
        </ScrollView>
        <Pressable accessibilityRole="button" accessibilityLabel="Fermer" onPress={() => { setCur(null); onClose(); }} hitSlop={10}
          style={{ position: 'absolute', top: 52, right: 18, width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,.15)', alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="close" size={26} color="#FFFFFF" />
        </Pressable>
        {onMakeFirst ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Mettre cette photo en premier" onPress={() => { setCur(null); onMakeFirst(at); }}
            style={{ position: 'absolute', top: 52, left: 18, minHeight: 44, paddingHorizontal: 16, borderRadius: 22, backgroundColor: 'rgba(255,255,255,.15)', flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Ionicons name="star-outline" size={18} color="#FFFFFF" />
            <Text style={{ color: '#FFFFFF', fontFamily: fonts.semibold }}>Mettre en premier</Text>
          </Pressable>
        ) : null}
        {onDelete ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Supprimer cette photo" onPress={() => { setCur(null); onDelete(at); }}
            style={{ position: 'absolute', bottom: 36, right: 18, minHeight: 44, paddingHorizontal: 16, borderRadius: 22, backgroundColor: 'rgba(220,38,38,.85)', flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Ionicons name="trash-outline" size={18} color="#FFFFFF" />
            <Text style={{ color: '#FFFFFF', fontFamily: fonts.semibold }}>Supprimer</Text>
          </Pressable>
        ) : null}
        {photos.length > 1 ? <Text style={{ position: 'absolute', bottom: 40, alignSelf: 'center', color: '#FFFFFF', fontFamily: fonts.semibold }}>Faites glisser pour voir les autres</Text> : null}
      </View>
    </Modal>
  );
}
