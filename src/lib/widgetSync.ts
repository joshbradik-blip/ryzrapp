// Pushes the companion's current snapshot to the home screen widget.
//
// iOS: the snapshot goes into the shared App Group's UserDefaults, where the
// SwiftUI widget in `targets/avatar-widget/` reads it, then WidgetKit is told
// to reload. Android: it goes into AsyncStorage (which the widget's headless
// task can read on its own periodic refresh) and both widget sizes are
// redrawn straight away.
//
// Both widget libraries are native modules, so a binary built before they
// were added has neither. Everything here is required lazily and wrapped, so
// on such a build a sync is a silent no-op rather than a crash.
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { WIDGET_APP_GROUP, WIDGET_SNAPSHOT_KEY, type WidgetSnapshot } from './avatarWidget';

let lastSynced: string | null = null;

export async function syncAvatarWidget(snapshot: WidgetSnapshot): Promise<void> {
  const json = JSON.stringify(snapshot);
  // Skip identical writes: WidgetKit budgets reloads, and the snapshot only
  // changes a few times a day at most.
  if (json === lastSynced) return;
  lastSynced = json;

  try {
    if (Platform.OS === 'ios') {
      const { ExtensionStorage } = require('@bacons/apple-targets') as typeof import('@bacons/apple-targets');
      new ExtensionStorage(WIDGET_APP_GROUP).set(WIDGET_SNAPSHOT_KEY, json);
      ExtensionStorage.reloadWidget();
    } else if (Platform.OS === 'android') {
      await AsyncStorage.setItem(WIDGET_SNAPSHOT_KEY, json);
      const { requestWidgetUpdate } = require('react-native-android-widget') as typeof import('react-native-android-widget');
      const { renderAvatarWidget, ANDROID_WIDGET_SMALL, ANDROID_WIDGET_WIDE } =
        require('../widgets/AvatarWidget') as typeof import('../widgets/AvatarWidget');
      for (const widgetName of [ANDROID_WIDGET_SMALL, ANDROID_WIDGET_WIDE]) {
        await requestWidgetUpdate({
          widgetName,
          renderWidget: () => renderAvatarWidget(widgetName, snapshot),
        });
      }
    }
  } catch {
    // Widget support missing from this binary, or the OS refused the reload.
    // Let the next change try again.
    lastSynced = null;
  }
}
