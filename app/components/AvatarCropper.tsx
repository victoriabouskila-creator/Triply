import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Image, Modal, PanResponder, Platform, Pressable, Text, View, useWindowDimensions } from 'react-native';
import { Button } from '@/components/ui';
import { colors, fonts, space } from '@/lib/theme';

export type PickedPhoto = { uri: string; width: number; height: number };
export type CropRect = { originX: number; originY: number; side: number };

const MAX_ZOOM = 3;

/**
 * Cadrage de la photo de profil : la photo ne change pas, vous la déplacez
 * et la zoomez sous un cercle. Renvoie le carré à recadrer dans la photo d'origine.
 */
export function AvatarCropper({ photo, onCancel, onConfirm, confirmLabel = 'Valider' }: {
  photo: PickedPhoto | null;
  onCancel: () => void;
  onConfirm: (crop: CropRect) => void | Promise<void>;
  confirmLabel?: string;
}) {
  const { width: screenW } = useWindowDimensions();
  const F = Math.min(screenW - 48, 320); // taille du cadre circulaire
  const [zoom, setZoom] = useState(1);
  const [pos, setPos] = useState({ dx: 0, dy: 0 });
  const start = useRef({ dx: 0, dy: 0 });
  const [saving, setSaving] = useState(false);

  const geo = useMemo(() => {
    if (!photo) return null;
    const s0 = Math.max(F / photo.width, F / photo.height); // couverture minimale du cadre
    const k = s0 * zoom;
    const W = photo.width * k;
    const H = photo.height * k;
    return { k, W, H, maxDx: Math.max(0, (W - F) / 2), maxDy: Math.max(0, (H - F) / 2) };
  }, [photo, F, zoom]);

  const clamp = (v: number, max: number) => Math.max(-max, Math.min(max, v));

  // Le geste lit la position et les limites dans des références : il n'est pas interrompu pendant le glissement.
  const posRef = useRef(pos); posRef.current = pos;
  const geoRef = useRef(geo); geoRef.current = geo;
  const responder = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => { start.current = { ...posRef.current }; },
    onPanResponderMove: (_, g) => {
      const gm = geoRef.current;
      if (!gm) return;
      setPos({ dx: clamp(start.current.dx + g.dx, gm.maxDx), dy: clamp(start.current.dy + g.dy, gm.maxDy) });
    },
  }), []);

  // Nouvelle photo : zoom 1 et cadrage placé vers le haut (là où se trouve en général le visage), pas au milieu.
  useEffect(() => {
    if (!photo) return;
    const s0 = Math.max(F / photo.width, F / photo.height);
    const maxDy = Math.max(0, (photo.height * s0 - F) / 2);
    setZoom(1);
    setPos({ dx: 0, dy: maxDy * 0.6 });
  }, [photo, F]);

  // Le zoom garde le point visible au centre du cadre (ex. le visage) au lieu de revenir au milieu de la photo.
  function changeZoom(z: number) {
    if (!photo) return;
    const nz = Math.max(1, Math.min(MAX_ZOOM, z));
    const ratio = nz / zoom;
    const s0 = Math.max(F / photo.width, F / photo.height);
    const W = photo.width * s0 * nz;
    const H = photo.height * s0 * nz;
    const maxDx = Math.max(0, (W - F) / 2);
    const maxDy = Math.max(0, (H - F) / 2);
    setPos({
      dx: clamp(pos.dx * ratio, maxDx),
      dy: clamp(pos.dy * ratio, maxDy),
    });
    setZoom(nz);
  }

  async function confirm() {
    if (!photo || !geo || saving) return;
    const left = F / 2 - geo.W / 2 + pos.dx; // position de l'image dans le cadre
    const top = F / 2 - geo.H / 2 + pos.dy;
    const side = F / geo.k;
    const originX = Math.max(0, Math.min(photo.width - side, -left / geo.k));
    const originY = Math.max(0, Math.min(photo.height - side, -top / geo.k));
    setSaving(true);
    try { await onConfirm({ originX: Math.round(originX), originY: Math.round(originY), side: Math.round(side) }); }
    finally { setSaving(false); }
  }

  return (
    <Modal visible={!!photo} animationType="slide" transparent={false} onRequestClose={onCancel}>
      <View style={{ flex: 1, backgroundColor: '#111', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <Text style={{ color: '#FFFFFF', fontFamily: fonts.display, fontSize: 22, marginBottom: 6 }}>Cadrez votre photo</Text>
        <Text style={{ color: '#D8D8D8', fontFamily: fonts.medium, fontSize: 14, marginBottom: space.lg, textAlign: 'center' }}>
          Faites glisser la photo pour la centrer, et zoomez avec − et +.
        </Text>

        {photo && geo ? (
          <View
            style={[{ width: F, height: F, borderRadius: F / 2, overflow: 'hidden', backgroundColor: '#000' }, Platform.OS === 'web' ? ({ cursor: 'grab', touchAction: 'none', userSelect: 'none' } as object) : null]}
            {...responder.panHandlers}
          >
            <Image
              pointerEvents="none"
              source={{ uri: photo.uri }}
              style={{ position: 'absolute', width: geo.W, height: geo.H, left: F / 2 - geo.W / 2 + pos.dx, top: F / 2 - geo.H / 2 + pos.dy }}
              resizeMode="cover"
            />
          </View>
        ) : null}

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 20, marginTop: space.lg }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Zoom arrière" onPress={() => changeZoom(zoom - 0.25)}
            style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: '#2A2A2A', alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="remove" size={28} color="#FFFFFF" />
          </Pressable>
          <Text style={{ color: '#FFFFFF', fontFamily: fonts.bold, fontSize: 15, minWidth: 56, textAlign: 'center' }}>{Math.round(zoom * 100)} %</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Zoom avant" onPress={() => changeZoom(zoom + 0.25)}
            style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: '#2A2A2A', alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="add" size={28} color="#FFFFFF" />
          </Pressable>
        </View>

        <View style={{ flexDirection: 'row', gap: 12, marginTop: space.xl, width: F }}>
          <Button label="Annuler" variant="outlineLight" onPress={onCancel} style={{ flex: 1 }} />
          <Button label={confirmLabel} onPress={confirm} loading={saving} style={{ flex: 1 }} />
        </View>
        <Text style={{ color: colors.muted, fontFamily: fonts.medium, fontSize: 12, marginTop: space.md }}>
          Votre photo n’est pas déformée : seule la partie dans le cercle est gardée.
        </Text>
      </View>
    </Modal>
  );
}
