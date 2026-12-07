// Identité « Corail lagon » — validée le 27/11/2026 (maquettes v2).
export const colors = {
  bg: '#FFFBF5',          // sable
  feed: '#FFFBF5',        // même fond partout : ce sont les ombres qui détachent les cartes
  card: '#FFFFFF',
  ink: '#14213D',         // encre nuit
  muted: '#4A5470',       // texte secondaire (contraste AA sur sable et blanc)
  line: '#EDE4D8',
  chip: '#F4EEE6',
  coral: '#F2542D',       // accents, cœurs
  primary: '#D2371A',     // boutons (texte blanc AA)
  primaryInk: '#FFFFFF',
  lagoon: '#13B5B1',      // IA, amis
  lagoonDark: '#0B7A77',  // liens, bouton « Suivre »
  lagoonInk: '#0B6B68',
  lagoonSoft: '#E3F7F6',
  sun: '#FFC145',
  sunSoft: '#FFF1D6',
  sunInk: '#7A4A00',
  coralSoft: '#FFE6DF',
  coralInk: '#B02E14',
  violetSoft: '#F1EEF9',
  violetInk: '#4B3C8C',
  certified: '#16A34A',
  certifiedInk: '#15803D',
  danger: '#B3261E',
};

export const fonts = {
  display: 'BricolageGrotesque_800ExtraBold',
  displaySemi: 'BricolageGrotesque_600SemiBold',
  body: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
};

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };
export const radius = { sm: 10, md: 14, lg: 22, xl: 26, pill: 999 };

export const type = {
  title: { fontFamily: fonts.display, fontSize: 30, color: colors.ink, letterSpacing: -0.6 },
  h2: { fontFamily: fonts.display, fontSize: 20, color: colors.ink },
  body: { fontFamily: fonts.body, fontSize: 16, color: colors.ink, lineHeight: 22 },
  small: { fontFamily: fonts.body, fontSize: 13, color: colors.muted, lineHeight: 18 },
  label: { fontFamily: fonts.semibold, fontSize: 14, color: colors.ink },
  strong: { fontFamily: fonts.bold, fontSize: 15, color: colors.ink },
};

// Zone tactile minimale (accessibilité)
export const HIT = 44;

// Délimitations : jamais de bordure de couleur. Bords arrondis + ombres douces en couches
// (style Airbnb / Apple) ; l'ombre s'accentue quand l'élément est actif ou choisi.
export const fieldShadow = { boxShadow: '0 1px 2px rgba(20,33,61,0.05), 0 4px 14px rgba(20,33,61,0.07)' };
export const fieldShadowFocus = { boxShadow: '0 2px 4px rgba(20,33,61,0.06), 0 10px 28px rgba(20,33,61,0.14)' };
export const shadow = { boxShadow: '0 1px 2px rgba(20,33,61,0.05), 0 8px 24px rgba(20,33,61,0.08)' };
export const shadowLift = fieldShadowFocus;
