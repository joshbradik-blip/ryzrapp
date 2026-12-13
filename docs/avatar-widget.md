# Companion home screen widget

The companion on the iOS and Android home screen, in two sizes:

- **Small (2x2):** the creature on the companion tile, dimmed by mood.
- **Medium / wide (4x2):** the creature plus character name, stage name, mood
  line and a progress bar to the next stage.

Both sit on the moonlit companion tile (`src/constants/companionTile.json`).
iOS draws it as a real radial gradient centred on the creature; Android's
RemoteViews only do linear gradients, so there it is top-light to
bottom-dark between the same outer stops. Widgets show stills only, never
clips, so neither has to match the clips' baked gradient exactly. The
colours are copied by hand into `targets/avatar-widget/expo-target.config.js`
and `src/widgets/AvatarWidget.tsx` (via `CompanionTile`); a tile change is a
native change and needs a new build.

Free for everyone, like the companion itself. Tapping either one opens
`ryzr://today` (the Today tab).

## How it gets its data

A widget can't run the app, so the app writes a **snapshot** whenever the
creature changes (`useAvatarWidgetSync` in `src/store/avatarStore.ts`, mounted
in `MainTabNavigator`). It waits for workout history to load first, so it can
never put an egg on the home screen of someone who has a Titan.

The snapshot (`src/lib/avatarWidget.ts`) holds the character, stage, names,
progress, the still URL for each of the three expressions, the **date of the
last workout**, and the whole **mood ladder** (line, brightness and art for
every rung). The widget only counts days since the last workout and picks the
rung, so the creature still gets sleepy on day 4 and cold on day 7 with the
app closed. Size never changes without the app, because vitality only grows
from things the app sees.

`npm run test:avatar` checks that the widget's day counting lands on the same
mood as the app's own maths for every gap length.

Widgets can't play video, so only the **stills** are used. Clips are not.

| | iOS | Android |
|---|---|---|
| Code | `targets/avatar-widget/*.swift` (SwiftUI) | `src/widgets/AvatarWidget.tsx` |
| Library | `@bacons/apple-targets` | `react-native-android-widget` |
| Snapshot stored in | App Group `group.com.ryzr.app` UserDefaults | AsyncStorage |
| Key | `ryzr.avatarWidget` | `ryzr.avatarWidget` |
| Mood rolls over | Timeline entry at each local midnight | Refresh every 3 h (`updatePeriodMillis`) |
| Stills | Downloaded once, downsampled to 360 px, cached in the App Group (refetched weekly) | Loaded by URL on each render |

## Shipping it

This is **native code. It needs a new store build on both platforms and
cannot go out as an OTA update.**

1. Set `ios.appleTeamId` in `app.json` (Apple Developer > Membership, 10
   characters). `@bacons/apple-targets` warns without it and the extension
   may fail to sign.
2. Bump the version (for example 1.0.22, iOS buildNumber 40, Android
   versionCode 42). Under the `appVersion` runtime policy that keeps this JS
   off 1.0.21 binaries. It is guarded anyway: on a binary without the widget
   modules every sync is a silent no-op.
3. `eas build -p ios --profile production` and `-p android`. EAS sees the
   widget extension (`com.ryzr.app.avatarwidget`) and the App Group, and
   registers both with Apple the first time if it manages your credentials.
4. Add the widget on a phone, finish a workout, and check it switches to the
   fired-up art.

The iOS widget needs iOS 17 or later. Older phones just don't show it in the
widget gallery, and the app is unaffected.

## Changing it

- Colours: Swift can't read `src/constants/theme.ts`, so
  `targets/avatar-widget/expo-target.config.js` repeats them. Keep both in
  step.
- The snapshot's shape: bump `WIDGET_SNAPSHOT_VERSION` and the matching
  `snapshotVersion` in `AvatarWidget.swift`.
- `targets/*/Assets.xcassets` is generated from the config on every prebuild,
  so it is git-ignored. Don't edit it by hand.
