// iOS home screen widget for the companion (small + medium). Generated into
// the Xcode project by @bacons/apple-targets on `expo prebuild`; edit the
// Swift here, never in ios/. See docs/avatar-widget.md.

/** @type {import('@bacons/apple-targets/app.plugin').ConfigFunction} */
module.exports = (config) => ({
  type: 'widget',
  name: 'AvatarWidget',
  displayName: 'RYZR Companion',
  bundleIdentifier: '.avatarwidget',
  // containerBackground / contentMarginsDisabled need iOS 17. Older phones
  // simply don't offer the widget; the app itself is unaffected.
  deploymentTarget: '17.0',
  icon: '../../assets/icon.png',
  // Mirrors src/constants/theme.ts — Swift cannot read the TS tokens, so keep
  // these in step if the theme changes.
  colors: {
    $widgetBackground: '#2E3850', // Colors.companionTile (gradient mid stop)
    $accent: '#FF6B22', // Colors.primary
    // The moonlit tile's three stops — src/constants/companionTile.json.
    TileLight: '#5B6C8E',
    TileMid: '#2E3850',
    TileEdge: '#161B28',
    DimOverlay: '#0B0F1A', // Colors.background (CompanionArt's overlay)
    Ember: '#FF6B22', // Colors.primary
    TextPrimary: '#EEF2FA', // Colors.text
    TextSecondary: '#C3CCDB', // Colors.textSecondary
    Muted: '#8E9AB2', // Colors.muted
    Track: '#243049', // Colors.surface3
  },
  images: {
    // Shown in the widget gallery and before the app has written a snapshot.
    WidgetPreview: './assets/preview.png',
  },
  entitlements: {
    'com.apple.security.application-groups':
      config.ios.entitlements['com.apple.security.application-groups'],
  },
});
