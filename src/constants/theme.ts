export const Colors = {
  background: '#0A0A0A',
  surface: '#1A1A1A',
  surface2: '#242424',
  surface3: '#2E2E2E',
  border: '#3A3A3A',
  primary: '#FF6B22',
  primaryDark: '#E8550A',
  flame: '#FF8C42',
  onPrimary: '#2A1004',
  text: '#FFFFFF',
  textSecondary: '#C6C6C6',
  muted: '#969696',
  danger: '#FF4444',
  warning: '#FFB344',
  success: '#3DDC84',
  info: '#44AAFF',
  // The companion's tile. Looping clips cannot carry transparency reliably
  // across iOS and Android, so they bake this exact colour as their
  // background and the tile matches it — the creature then reads as living
  // in a lit alcove rather than sitting on a visible video rectangle.
  companionTile: '#0E0E0E',
  // Warm light behind the creature and a thin rim on its tile. Most of the
  // art is dark charcoal and sleeps under a dim layer, so without these it
  // sinks into the near-black tile. Mirrored in
  // targets/avatar-widget/expo-target.config.js for the iOS widget.
  companionGlow: '#FF6B22',
  companionRim: 'rgba(255, 107, 34, 0.45)',
};

// Ember gradient pairs for CTAs and accents.
export const Gradients = {
  primary: ['#FF8C42', '#E8550A'] as const,
  ember: ['#FF6B22', '#CC3A00'] as const,
};

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
};

export const FontSize = {
  xs: 12,
  sm: 14,
  md: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
  hero: 48,
};

export const BorderRadius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  full: 999,
};
