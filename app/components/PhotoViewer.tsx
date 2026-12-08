import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { Modal, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { fonts } from '@/lib/theme';

// Affichage plein écran des photos, on fait défiler de gauche à droite.
export function PhotoViewer({ photos, start, onClose }: { photos: { url?: string }[]; start: number | null; onClose: () => void }) {
  const { width, height } = useWindowDimensions();
  if (start == null) return null;
  return (
    <Modal visible animationType="fade" onRequestClose={onClose} transparent>
      <View style={{ flex: 1, backgroundColor: '#0B0F1A' }}>
        <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} contentOffset={{ x: start * width, y: 0 }}>
          {photos.map((p, i) => (
            <View key={i} style={{ width, height, alignItems: 'center', justifyContent: 'center' }}>
              <Image source={p.url ? { uri: p.url } : undefined} style={{ width, height: height * 0.8 }} contentFit="contain" accessibilityLabel={`Photo ${i + 1} sur ${photos.length}`} />
            </View>
          ))}
        </ScrollView>
        <Pressable accessibilityRole="button" accessibilityLabel="Fermer" onPress={onClose} hitSlop={10}
          style={{ position: 'absolute', top: 52, right: 18, width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,.15)', alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="close" size={26} color="#FFFFFF" />
        </Pressable>
        {photos.length > 1 ? <Text style={{ position: 'absolute', bottom: 40, alignSelf: 'center', color: '#FFFFFF', fontFamily: fonts.semibold }}>Faites glisser pour voir les autres</Text> : null}
      </View>
    </Modal>
  );
}
