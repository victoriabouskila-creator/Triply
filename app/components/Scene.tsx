import { LinearGradient } from 'expo-linear-gradient';
import { useState, type ReactNode } from 'react';
import { Image } from 'expo-image';
import { Text, View, type ViewStyle } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { SCENES, type SceneKey } from '@/lib/scenes';
import { colors, fonts } from '@/lib/theme';

// Destination → illustration. Si rien ne correspond, on n'invente pas de monument :
// on affiche un dégradé avec le nom de la destination.
const BY_CITY: [RegExp, SceneKey][] = [
  [/new[ -]?york|manhattan|brooklyn/i, 'newyork'],
  [/paris/i, 'paris'],
  [/rome|roma/i, 'rome'],
  [/bali|ubud/i, 'bali'],
  [/big ben|westminster/i, 'westminster'],
  [/londres|london/i, 'london'],
  [/tokyo|kyoto|osaka|fuji/i, 'tokyo'],
  [/lisbonne|lisboa|lisbon|porto/i, 'lisbon'],
  [/hong ?kong/i, 'hongkong'],
  [/bangkok|krung thep/i, 'bangkok'],
  [/macau|macao/i, 'macau'],
  [/egypt|égypte|caire|cairo|gizeh|giza/i, 'egypt'],
  [/costa ?rica|arenal/i, 'costarica'],
  [/canada|banff|jasper|moraine|lake louise/i, 'canada'],
  [/grèce|grece|greece|santorin|athènes|athenes|mykonos/i, 'greece'],
  [/\brio\b|brésil|bresil|brazil/i, 'rio'],
  [/\bnice\b/i, 'nice'],
  [/los angeles|hollywood/i, 'losangeles'],
  [/barcelon/i, 'barcelona'],
  [/miami/i, 'miami'],
  [/taj|agra|\binde\b|india|inde/i, 'taj'],
  [/venise|venice|venezia/i, 'venice'],
  [/sydney/i, 'sydney'],
  [/amsterdam/i, 'amsterdam'],
  [/san francisco|golden gate/i, 'sanfrancisco'],
  [/athènes|athenes|athens/i, 'athens'],
  [/dubai|dubaï/i, 'dubai'],
  [/singapo/i, 'singapore'],
  [/marrakech|marrakesh|maroc|morocco/i, 'marrakech'],
];
const BY_COUNTRY: Record<string, SceneKey> = {
  US: 'newyork', FR: 'paris', IT: 'rome', ID: 'bali', GB: 'london', JP: 'tokyo', PT: 'lisbon',
  HK: 'hongkong', TH: 'bangkok', MO: 'macau', EG: 'egypt', CR: 'costarica', CA: 'canada', GR: 'greece', BR: 'rio', MA: 'marrakech', IN: 'taj', AU: 'sydney', NL: 'amsterdam', AE: 'dubai', SG: 'singapore',
  MV: 'beach', SC: 'beach', MU: 'beach', PF: 'beach', GP: 'beach', MQ: 'beach', RE: 'beach',
};

export function sceneFor(label?: string | null, countryCode?: string | null): SceneKey | null {
  if (label) for (const [re, k] of BY_CITY) if (re.test(label)) return k;
  if (countryCode && BY_COUNTRY[countryCode]) return BY_COUNTRY[countryCode];
  return null;
}

const FALLBACKS: [string, string][] = [['#0E8C89', '#13B5B1'], ['#D2371A', '#F2765A'], ['#14213D', '#3A4D8F'], ['#7A4A00', '#E0A030']];

// Par défaut (contain) : la photo entière, sans recadrage, à sa vraie proportion (16:9 sauf indication).
// fit « cover » : la photo remplit la zone, recadrée (décor).
export function Scene({
  scene, height, radius = 0, title, style, children, fallbackSeed = '', fit = 'contain', ratio,
}: {
  scene: SceneKey | null; height: number; radius?: number; title?: string; style?: ViewStyle;
  children?: ReactNode; fallbackSeed?: string; fit?: 'cover' | 'contain';
  // Format de la zone (ex. 16/9) : remplace la hauteur fixe.
  ratio?: number;
}) {
  const s = scene ? SCENES[scene] : null;
  const fb = FALLBACKS[[...fallbackSeed].reduce((a, c) => a + c.charCodeAt(0), 0) % FALLBACKS.length];
  const photoContain = !!s?.image && fit === 'contain';
  const photoRatio = ratio ?? 16 / 9;
  // Largeur réelle de la zone, mesurée à l'affichage : la photo suit l'écran et le redimensionnement.
  const [boxW, setBoxW] = useState(0);
  return (
    <View
      onLayout={(e) => setBoxW(e.nativeEvent.layout.width)}
      accessible={!children}
      accessibilityRole="image"
      accessibilityLabel={s ? `Illustration : ${s.label}` : title ? `Couverture : ${title}` : 'Couverture'}
      style={[
        photoContain ? { width: '100%', borderRadius: radius, overflow: 'hidden' }
          : ratio ? { width: '100%', aspectRatio: ratio, borderRadius: radius, overflow: 'hidden' }
          : { height, borderRadius: radius, overflow: 'hidden' },
        style,
      ]}
    >
      {!photoContain ? (
        <LinearGradient colors={s ? s.sky : fb} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} />
      ) : null}
      {photoContain ? (
        <Image
          source={s!.image as number}
          style={{ width: boxW || '100%', height: boxW ? boxW / photoRatio : undefined, aspectRatio: photoRatio, borderRadius: radius }}
          contentFit="contain"
          accessible={false}
        />
      ) : s?.image ? (
        <Image source={s.image as number} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} contentFit="cover" accessible={false} />
      ) : s?.svg ? (
        <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }}>
          <SvgXml xml={s.svg} width="100%" height="100%" preserveAspectRatio="xMidYMid slice" />
        </View>
      ) : title ? (
        <Text style={{ position: 'absolute', right: 12, top: 10, fontFamily: fonts.display, fontSize: Math.min(40, height / 3), color: 'rgba(255,255,255,.25)' }} numberOfLines={1}>
          {title}
        </Text>
      ) : null}
      {children}
    </View>
  );
}

/** Dégradé sombre en bas d'une image, pour du texte blanc lisible. */
export function Shade({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return (
    <LinearGradient
      colors={['rgba(20,33,61,0)', 'rgba(20,33,61,0.86)']}
      style={[{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: 34, paddingHorizontal: 12, paddingBottom: 10 }, style]}
    >
      {children}
    </LinearGradient>
  );
}

export const sceneInk = colors.primaryInk;
