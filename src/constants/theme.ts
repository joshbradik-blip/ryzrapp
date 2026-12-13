import companionTile from './companionTile.json';

// Night Track: deep navy, ember orange for action, ice blue for information.
// Navy rather than neutral black so the charcoal-and-ember companion has
// something to stand against, and so orange reads as the one warm thing on
// screen.
export const Colors = {
  background: '#0B0F1A',
  surface: '#141A2A',
  surface2: '#1A2133',
  surface3: '#243049',
  border: '#2A3550',
  primary: '#FF6B22',
  primaryDark: '#E8550A',
  flame: '#FF8C42',
  onPrimary: '#1A0A02',
  text: '#EEF2FA',
  textSecondary: '#C3CCDB',
  muted: '#8E9AB2',
  danger: '#FF5A5A',
  warning: '#FFB344',
  success: '#5BE39B',
  info: '#7CC4FF',
  // Secondary accent: information, links, the coach. Never a CTA — that is
  // always ember.
  ice: '#7CC4FF',
  iceSoft: '#B5DDFF',
  // The companion's tile, as one flat colour: the gradient's mid stop. Only
  // for places that cannot draw `CompanionTile` (a plain View behind a
  // loading state). The real tile is the gradient — see below.
  companionTile: companionTile.stops[1][1] as string,
};

// The companion's moonlit tile: a cool spotlight from above. A contract with
// the art — the 36 clips have exactly this gradient baked in (they cannot
// carry transparency across platforms), so it lives in companionTile.json and
// is read from there by the app, scripts/rebake-avatar-clips.py and the
// uploader. Change it there and re-run the rebake. The widgets copy it by hand.
export const CompanionTile = {
  /** Centre of the radial gradient, as fractions of the tile. */
  cx: companionTile.center[0],
  cy: companionTile.center[1],
  /** Radius as a fraction of the tile's side (farthest corner from centre). */
  r: companionTile.radius,
  stops: companionTile.stops.map(([offset, color]) => ({
    offset: offset as number,
    color: color as string,
  })),
};

// Ember gradient pairs for CTAs and accents.
export const Gradients = {
  primary: ['#FF8C42', '#E8550A'] as const,
  ember: ['#FF6B22', '#CC3A00'] as const,
};

// Archivo for words and numbers, JetBrains Mono for data labels (the
// "timing screen" voice: dates, units, small caps-like tags). Loaded in
// App.tsx. Each weight is its own family: Android cannot synthesise a weight
// for a custom font, so never pair these with `fontWeight`.
export const Fonts = {
  regular: 'Archivo_400Regular',
  medium: 'Archivo_500Medium',
  bold: 'Archivo_700Bold',
  black: 'Archivo_900Black',
  mono: 'JetBrainsMono_500Medium',
  monoBold: 'JetBrainsMono_700Bold',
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
