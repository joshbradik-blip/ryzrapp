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
    $widgetBackground: '#0E0E0E', // Colors.companionTile
    $accent: '#FF6B22', // Colors.primary
    CompanionTile: '#0E0E0E', // Colors.companionTile
    DimOverlay: '#0A0A0A', // Colors.background (CompanionArt's overlay)
    Ember: '#FF6B22', // Colors.primary
    TextSecondary: '#C6C6C6', // Colors.textSecondary
    Muted: '#969696', // Colors.muted
    Track: '#2E2E2E', // Colors.surface3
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
