export const colors = {
  bg: '#FAF8F5',
  card: '#FFFFFF',
  ink: '#16222A',
  muted: '#6B7780',
  line: '#E7E2DA',
  primary: '#0E3B43',      // bleu canard profond
  primaryInk: '#FFFFFF',
  accent: '#E8765A',       // corail coucher de soleil
  danger: '#B3261E',
  success: '#2E7D5B',
  chip: '#EFEAE2',
};

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };
export const radius = { sm: 8, md: 14, lg: 22, pill: 999 };

export const type = {
  title: { fontSize: 28, fontWeight: '700' as const, color: colors.ink, letterSpacing: -0.5 },
  h2: { fontSize: 20, fontWeight: '700' as const, color: colors.ink },
  body: { fontSize: 16, color: colors.ink, lineHeight: 22 },
  small: { fontSize: 13, color: colors.muted },
  label: { fontSize: 14, fontWeight: '600' as const, color: colors.ink },
};

// Taille minimale des zones tactiles (accessibilité)
export const HIT = 44;
