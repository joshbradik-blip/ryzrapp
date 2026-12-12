// Headless task the Android launcher wakes when a companion widget is added,
// resized or due its periodic refresh (`updatePeriodMillis` in app.json).
// The app is not running, so it draws from the last snapshot the app saved;
// `widgetViewFor` re-reads today's date, which is how the creature dims on
// the home screen while the app stays closed.
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { WidgetTaskHandlerProps } from 'react-native-android-widget';
import { WIDGET_SNAPSHOT_KEY, parseWidgetSnapshot } from '../lib/avatarWidget';
import { renderAvatarWidget } from './AvatarWidget';

export async function widgetTaskHandler(props: WidgetTaskHandlerProps): Promise<void> {
  switch (props.widgetAction) {
    case 'WIDGET_ADDED':
    case 'WIDGET_UPDATE':
    case 'WIDGET_RESIZED': {
      const snapshot = parseWidgetSnapshot(await AsyncStorage.getItem(WIDGET_SNAPSHOT_KEY));
      props.renderWidget(renderAvatarWidget(props.widgetInfo.widgetName, snapshot));
      break;
    }
    default:
      // Taps are OPEN_URI and handled natively; nothing to clean up on delete.
      break;
  }
}
