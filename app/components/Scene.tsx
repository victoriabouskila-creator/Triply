import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { Image } from 'expo-image';
import { Text, useWindowDimensions, View, type ViewStyle } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { SCENES, type SceneKey } from '@/lib/scenes';
import { colors, fonts } from '@/lib/theme';

// Destination → illustration. Si rien ne correspond, on n'invente pas de monument :
// on affiche un dégradé avec le nom de la destination.
const BY_CITY: [RegExp, SceneKey][] = [
  // Villes ajoutées le 11/12/2026, avant les pays (Le Caire avant l’Égypte, Zermatt avant la Suisse…).
  [/machu ?picchu|aguas calientes/i, 'machupicchu'],
  [/bora ?bora|tahiti|polyn[eé]sie|moorea/i, 'borabora'],
  [/\ble caire\b|\bcaire\b|cairo/i, 'cairo'],
  [/h[oô]i ?an/i, 'hoian'],
  [/sidi ?bou ?sa[iï]d|tunis|tunisie|tunisia|carthage/i, 'sidibousaid'],
  [/hobart|tasmani/i, 'hobart'],
  [/chamonix|mont[- ]blanc/i, 'chamonix'],
  [/colmar|alsace|petite venise/i, 'colmar'],
  [/\bpise\b|\bpisa\b/i, 'pisa'],
  [/v[eé]rone|verona|lac de garde|garda/i, 'verona'],
  [/sintra|cascais/i, 'sintra'],
  [/zermatt|cervin|matterhorn/i, 'zermatt'],
  [/lucques|lucca/i, 'lucca'],
  [/san ?gimignano/i, 'sangimignano'],
  [/sienne|siena/i, 'siena'],
  [/montepulciano|pienza|val d.?orcia|montalcino/i, 'montepulciano'],
  [/fowey/i, 'fowey'],
  [/mevagissey/i, 'mevagissey'],
  [/falmouth/i, 'falmouth'],
  [/st\.? ?ives|saint[- ]ives/i, 'stives'],
  [/selfoss|cercle d.or|golden circle|thingvellir|geysir|gullfoss/i, 'selfoss'],
  [/seljalandsfoss/i, 'seljalandsfoss'],
  [/sk[oó]gafoss|sk[oó]gar/i, 'skogafoss'],
  [/\bv[ií]k(?![a-z])|reynisfjara|dyrh[oó]laey/i, 'vik'],
  [/galway|connemara|\baran\b/i, 'galway'],
  [/doolin|burren/i, 'doolin'],
  [/moher/i, 'moher'],
  [/lahinch/i, 'lahinch'],
  [/canmore|kananaskis/i, 'canmore'],
  [/\bbanff\b/i, 'banff'],
  [/lac louise|lake louise|moraine/i, 'lakelouise'],
  [/\bjasper\b|icefields|promenade des glaciers/i, 'jasper'],
  [/hakone|fuji|lac ashi|lake ashi|kawaguchiko/i, 'hakone'],
  [/ayutthaya|ayuthaya/i, 'ayutthaya'],
  [/chiang ?ma[iï]|chiang ?rai|\bpai\b/i, 'chiangmai'],
  [/krabi|ao nang|railay|phi ?phi|phuket|koh lanta/i, 'krabi'],
  [/s[eé]oul/i, 'seoul'],
  [/jeonju/i, 'jeonju'],
  [/gyeongju/i, 'gyeongju'],
  [/\bhu[eé](?![a-z])/i, 'hue'],
  [/h[oô] ?chi ?minh|sa[iï]gon|m[eé]kong/i, 'saigon'],
  [/\bbari\b/i, 'bari'],
  [/polignano/i, 'polignano'],
  [/monopoli/i, 'monopoli'],
  [/ostuni|alberobello|trulli|valle d.?itria/i, 'ostuni'],
  [/cadix|c[aá]diz/i, 'cadiz'],
  [/vejer/i, 'vejer'],
  [/tarifa|bolonia/i, 'tarifa'],
  [/estepona|marbella|costa del sol/i, 'estepona'],
  [/saint[- ]?malo|dinard/i, 'saintmalo'],
  [/cancale/i, 'cancale'],
  [/\bdinan\b/i, 'dinan'],
  [/fr[eé]hel|fort la latte|erquy/i, 'frehel'],
  [/\bblois\b/i, 'blois'],
  [/cheverny/i, 'cheverny'],
  [/chambord|chenonceau|amboise|ch[aâ]teaux? de la loire/i, 'chambord'],
  [/beaugency/i, 'beaugency'],
  [/holbrook|petrified forest|for[eê]t p[eé]trifi/i, 'holbrook'],
  [/winslow|meteor crater/i, 'winslow'],
  [/flagstaff|sedona/i, 'flagstaff'],
  [/\bwilliams\b|grand canyon|route 66/i, 'williams'],
  [/aveiro|costa nova/i, 'aveiro'],
  [/nazar[eé]/i, 'nazare'],
  [/peniche|baleal|berlengas?|[oó]bidos/i, 'peniche'],
  [/ericeira|mafra/i, 'ericeira'],
  [/avignon|pont du gard|ch[aâ]teauneuf/i, 'avignon'],
  [/saint[- ]?r[eé]my|alpilles/i, 'saintremy'],
  [/les baux|baux[- ]de[- ]provence|gordes|luberon|roussillon/i, 'baux'],
  [/\barles\b|camargue|saintes[- ]maries/i, 'arles'],
  [/monterey|pacific grove/i, 'monterey'],
  [/carmel/i, 'carmel'],
  [/big ?sur|highway 1|bixby/i, 'bigsur'],
  [/santa ?barbara|montecito/i, 'santabarbara'],
  // Villes ajoutées le 03/12/2026 : testées en premier car plus précises que les pays.
  [/valencia|valence(?![^]*france)/i, 'valencia'],
  [/\blyon\b/i, 'lyon'],
  [/granada|grenade|alhambra/i, 'granada'],
  [/salzbo?urg|autriche|austria/i, 'salzburg'],
  [/\bbergen\b/i, 'bergen'],
  [/cracovie|krak[oó]w|pologne|poland/i, 'krakow'],
  [/abu ?dhabi|abou ?dabi/i, 'abudhabi'],
  [/\bdoha\b|qatar/i, 'doha'],
  [/osaka/i, 'osaka'],
  [/shanghai|\bchine\b|\bchina\b/i, 'shanghai'],
  [/seattle/i, 'seattle'],
  [/nouvelle[ -]orl[eé]ans|new orleans|louisiane/i, 'neworleans'],
  [/las vegas|nevada/i, 'lasvegas'],
  [/vancouver/i, 'vancouver'],
  [/cusco|cuzco|machu|vall[eé]e sacr[eé]e/i, 'cusco'],
  [/siem ?reap|angkor|cambodge|cambodia/i, 'siemreap'],
  [/jaipur|rajasthan/i, 'jaipur'],
  [/auckland|nouvelle[ -]z[eé]lande|new zealand/i, 'auckland'],
  [/bruxelles|brussels|belgique|belgium/i, 'brussels'],
  [/munich|m[uü]nchen|bavi[eè]re|allemagne|germany/i, 'munich'],
  [/dublin|irlande|ireland/i, 'dublin'],
  [/helsinki|finlande|finland/i, 'helsinki'],
  [/reykjav[ií]k|islande|iceland/i, 'reykjavik'],
  [/tallinn|estonie|estonia/i, 'tallinn'],
  [/strasbourg|alsace|colmar/i, 'strasbourg'],
  [/bordeaux/i, 'bordeaux'],
  [/[eé]vora|alentejo/i, 'evora'],
  [/ljubljana|slov[eé]nie|slovenia/i, 'ljubljana'],
  [/\bsplit\b/i, 'split'],
  [/troms[øo]|laponie|aurores/i, 'tromso'],
  [/boston/i, 'boston'],
  [/montr[eé]al/i, 'montreal'],
  [/panama/i, 'panama'],
  [/zanzibar|tanzanie|tanzania/i, 'zanzibar'],
  [/ta[iï]pei|ta[iï]wan/i, 'taipei'],
  [/busan|pusan|cor[eé]e|korea/i, 'busan'],
  [/new[ -]?york|manhattan|brooklyn/i, 'newyork'],
  [/paris/i, 'paris'],
  [/rome|roma/i, 'rome'],
  [/bali|ubud/i, 'bali'],
  [/big ben|westminster/i, 'westminster'],
  [/londres|london/i, 'london'],
  [/kyoto/i, 'kyoto'],
  [/tokyo|fuji/i, 'tokyo'],
  [/lisbonne|lisboa|lisbon|porto/i, 'lisbon'],
  [/hong ?kong/i, 'hongkong'],
  [/bangkok|krung thep/i, 'bangkok'],
  [/macau|macao/i, 'macau'],
  [/egypt|égypte|caire|cairo|gizeh|giza/i, 'egypt'],
  [/costa ?rica|arenal/i, 'costarica'],
  [/canada|banff|jasper|moraine|lake louise/i, 'canada'],
  [/athènes|athenes|athens|acropole/i, 'athens'],
  [/grèce|grece|greece|santorin|mykonos/i, 'greece'],
  [/\brio\b|brésil|bresil|brazil/i, 'rio'],
  [/\bnice\b/i, 'nice'],
  [/marseille|calanques/i, 'marseille'],
  [/los angeles|hollywood/i, 'losangeles'],
  [/barcelon/i, 'barcelona'],
  [/miami/i, 'miami'],
  [/taj|agra|\binde\b|india|inde/i, 'taj'],
  [/venise|venice|venezia/i, 'venice'],
  [/sydney/i, 'sydney'],
  [/amsterdam/i, 'amsterdam'],
  [/san francisco|golden gate/i, 'sanfrancisco'],
  [/dubai|dubaï/i, 'dubai'],
  [/singapo/i, 'singapore'],
  [/marrakech|marrakesh|maroc|morocco/i, 'marrakech'],
  [/istanbul|turquie|turkey|türkiye/i, 'istanbul'],
  [/mexico|mexique|ciudad de m[eé]xico/i, 'mexico'],
  [/buenos ?aires|argentine|argentina/i, 'buenosaires'],
  [/havane|havana|la habana|cuba/i, 'havana'],
  [/melbourne/i, 'melbourne'],
  [/qu[eé]bec/i, 'quebec'],
  [/s[eé]ville|sevilla|andalousie/i, 'seville'],
  [/naples|napoli|amalfi|pomp[eé]i/i, 'naples'],
  [/dubrovnik|croatie|croatia/i, 'dubrovnik'],
  [/\boslo\b|norv[eè]ge|norway|fjord/i, 'oslo'],
  [/lucerne|luzern|suisse|switzerland|zurich|gen[eè]ve/i, 'lucerne'],
  [/chicago/i, 'chicago'],
  [/washington/i, 'washington'],
  [/\blima\b|p[eé]rou|peru/i, 'lima'],
  [/cartag[eè]n|carthag[eè]ne|colombie|colombia/i, 'cartagena'],
  [/hano[iï]|vietnam|viet nam|ha ?long/i, 'hanoi'],
  [/p[eé]tra|jordanie|jordan/i, 'petra'],
];
const BY_COUNTRY: Record<string, SceneKey> = {
  US: 'newyork', FR: 'paris', IT: 'rome', ID: 'bali', GB: 'london', JP: 'tokyo', PT: 'lisbon',
  HK: 'hongkong', TH: 'bangkok', MO: 'macau', EG: 'egypt', CR: 'costarica', CA: 'canada', GR: 'greece', BR: 'rio', MA: 'marrakech', IN: 'taj', AU: 'sydney', NL: 'amsterdam', AE: 'dubai', SG: 'singapore', TR: 'istanbul', MX: 'mexico', AR: 'buenosaires', CU: 'havana', ES: 'barcelona', HR: 'dubrovnik', NO: 'oslo', CH: 'lucerne', PE: 'lima', CO: 'cartagena', VN: 'hanoi', JO: 'petra',
  AT: 'salzburg', PL: 'krakow', QA: 'doha', CN: 'shanghai', KH: 'siemreap', NZ: 'auckland', BE: 'brussels', DE: 'munich', IE: 'dublin', FI: 'helsinki', IS: 'reykjavik', EE: 'tallinn', SI: 'ljubljana', PA: 'panama', TZ: 'zanzibar', TW: 'taipei', KR: 'busan',
  TN: 'sidibousaid',
  MV: 'beach', SC: 'beach', MU: 'beach', PF: 'beach', GP: 'beach', MQ: 'beach', RE: 'beach',
};

export function sceneFor(label?: string | null, countryCode?: string | null): SceneKey | null {
  if (label) for (const [re, k] of BY_CITY) if (re.test(label)) return k;
  if (countryCode && BY_COUNTRY[countryCode]) return BY_COUNTRY[countryCode];
  return null;
}

const FALLBACKS: [string, string][] = [['#0E8C89', '#13B5B1'], ['#D2371A', '#F2765A'], ['#14213D', '#3A4D8F'], ['#7A4A00', '#E0A030']];

// Photo : la zone prend le format des illustrations (4:3 par défaut) sur toute la largeur disponible,
// et la photo la remplit exactement : rien n'est coupé, aucun fond autour.
// Avec une hauteur fixe sans ratio (décor), la photo remplit la zone et peut être recadrée.
export function Scene({
  scene, height, radius = 0, title, style, children, fallbackSeed = '', fit = 'contain', ratio,
}: {
  scene: SceneKey | null; height: number; radius?: number; title?: string; style?: ViewStyle;
  children?: ReactNode; fallbackSeed?: string; fit?: 'cover' | 'contain';
  ratio?: number;
}) {
  const s = scene ? SCENES[scene] : null;
  const fb = FALLBACKS[[...fallbackSeed].reduce((a, c) => a + c.charCodeAt(0), 0) % FALLBACKS.length];
  // Quand la taille de l'écran ou de la fenêtre change, la zone est recalculée.
  const { width: winW } = useWindowDimensions();
  const photoFormat = !!s?.image && (fit === 'contain' || !!ratio);
  const box: ViewStyle = photoFormat
    ? { width: '100%', aspectRatio: ratio ?? 4 / 3 }
    : ratio ? { width: '100%', aspectRatio: ratio } : { height };
  return (
    <View
      key={winW}
      accessible={!children}
      accessibilityRole="image"
      accessibilityLabel={s ? `Illustration : ${s.label}` : title ? `Couverture : ${title}` : 'Couverture'}
      style={[box, { borderRadius: radius, overflow: 'hidden' }, style]}
    >
      {!s?.image ? (
        <LinearGradient colors={s ? s.sky : fb} style={FILL} />
      ) : null}
      {s?.image ? (
        <Image source={s.image as number} style={FILL} contentFit="cover" contentPosition="center" accessible={false} />
      ) : s?.svg ? (
        <View style={FILL}>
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

const FILL = { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 } as const;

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
