import './global.css';
import React from 'react';
import { initNotifications } from './src/lib/notifications';
import { enableHealthSync } from './src/lib/healthProvider';
import { initMetaAdsTracking } from './src/lib/metaAds';
import { initFeatureFlags } from './src/lib/featureFlags';
import { useAvatarStore } from './src/store/avatarStore';
import { trackEvent } from './src/lib/funnel';
import { NavigationContainer } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { RootNavigator } from './src/navigation/RootNavigator';
import { Colors } from './src/constants/theme';

export default function App() {
  React.useEffect(() => {
    initNotifications();
    enableHealthSync();
    initMetaAdsTracking();
    initFeatureFlags();
    trackEvent('app_opened', undefined, true);
    // Feeds the companion's vitality. Idempotent per calendar day.
    useAvatarStore.getState().recordOpen();
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: Colors.background }}>
      <StatusBar style="light" backgroundColor={Colors.background} />
      <NavigationContainer
        theme={{
          dark: true,
          colors: {
            primary: Colors.primary,
            background: Colors.background,
            card: Colors.surface,
            text: Colors.text,
            border: Colors.border,
            notification: Colors.primary,
          },
          fonts: {
            regular: { fontFamily: 'System', fontWeight: '400' },
            medium: { fontFamily: 'System', fontWeight: '500' },
            bold: { fontFamily: 'System', fontWeight: '700' },
            heavy: { fontFamily: 'System', fontWeight: '900' },
          },
        }}
      >
        <RootNavigator />
      </NavigationContainer>
    </GestureHandlerRootView>
  );
}
