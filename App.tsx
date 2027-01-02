import './global.css';
import React from 'react';
import { initNotifications } from './src/lib/notifications';
import { enableHealthSync } from './src/lib/healthProvider';
import { initMetaAdsTracking } from './src/lib/metaAds';
import { initFeatureFlags } from './src/lib/featureFlags';
import { initAppUpdates, navigationRef } from './src/lib/appUpdates';
import { initMoodRules } from './src/store/avatarStore';
import { useAvatarStore } from './src/store/avatarStore';
import { trackEvent } from './src/lib/funnel';
import { NavigationContainer } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { RootNavigator } from './src/navigation/RootNavigator';
import { View } from 'react-native';
import { useFonts } from 'expo-font';
import { Archivo_400Regular } from '@expo-google-fonts/archivo/400Regular';
import { Archivo_500Medium } from '@expo-google-fonts/archivo/500Medium';
import { Archivo_700Bold } from '@expo-google-fonts/archivo/700Bold';
import { Archivo_900Black } from '@expo-google-fonts/archivo/900Black';
import { JetBrainsMono_500Medium } from '@expo-google-fonts/jetbrains-mono/500Medium';
import { JetBrainsMono_700Bold } from '@expo-google-fonts/jetbrains-mono/700Bold';
import { Colors, Fonts } from './src/constants/theme';

export default function App() {
  React.useEffect(() => {
    initNotifications();
    enableHealthSync();
    initMetaAdsTracking();
    initFeatureFlags();
    initMoodRules();
    initAppUpdates();
    trackEvent('app_opened', undefined, true);
    // Feeds the companion's vitality. Idempotent per calendar day.
    useAvatarStore.getState().recordOpen();
  }, []);

  // Per-weight imports so only the six faces we use are bundled, not all
  // eighteen of each family. Font files ship in the JS bundle, so this works
  // over OTA. On a load error we render anyway: an unknown fontFamily falls
  // back to the system font, which beats a blank app.
  const [fontsLoaded, fontError] = useFonts({
    Archivo_400Regular,
    Archivo_500Medium,
    Archivo_700Bold,
    Archivo_900Black,
    JetBrainsMono_500Medium,
    JetBrainsMono_700Bold,
  });
  if (!fontsLoaded && !fontError) {
    return <View style={{ flex: 1, backgroundColor: Colors.background }} />;
  }

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: Colors.background }}>
      <StatusBar style="light" backgroundColor={Colors.background} />
      <NavigationContainer
        ref={navigationRef}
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
            regular: { fontFamily: Fonts.regular, fontWeight: 'normal' },
            medium: { fontFamily: Fonts.medium, fontWeight: 'normal' },
            bold: { fontFamily: Fonts.bold, fontWeight: 'normal' },
            heavy: { fontFamily: Fonts.black, fontWeight: 'normal' },
          },
        }}
      >
        <RootNavigator />
      </NavigationContainer>
    </GestureHandlerRootView>
  );
}
