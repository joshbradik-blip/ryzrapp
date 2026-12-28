import React from 'react';
import { ActivityIndicator, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { GradientButton } from '../../components/ui/GradientButton';
import { CoachRyzPortrait } from '../../components/onboarding/CoachRyzPortrait';
import { Colors, Fonts } from '../../constants/theme';
import { useSetupSync } from '../../store/setupSync';

/**
 * Between signing in and the app, for someone with no setup on this phone:
 * looks for the one saved to their account. Usually gone in under a second.
 * If it can't be reached they can try again or set up afresh, never stuck.
 */
export function RestoreSetupScreen() {
  const { status, retry, skip } = useSetupSync();
  const failed = status === 'failed';
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: Colors.background }}>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <CoachRyzPortrait size={96} />
        <Text accessibilityRole="header" style={{ color: Colors.text, fontFamily: Fonts.black, fontSize: 26, lineHeight: 32, textAlign: 'center', marginTop: 20 }}>
          {failed ? "I couldn't check for your saved plan" : 'Looking for your saved plan…'}
        </Text>
        {failed ? (
          <>
            <Text style={{ color: Colors.textSecondary, fontFamily: Fonts.regular, fontSize: 16, lineHeight: 23, textAlign: 'center', marginTop: 8 }}>
              If you've used RYZR before, check your internet and try again. If you're new, go ahead and set up.
            </Text>
            <GradientButton title="Try again" onPress={retry} style={{ alignSelf: 'stretch', marginTop: 28 }} />
            <TouchableOpacity onPress={skip} accessibilityRole="button" style={{ minHeight: 52, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center', marginTop: 8 }}>
              <Text style={{ color: Colors.textSecondary, fontFamily: Fonts.bold, fontSize: 16 }}>Set up now</Text>
            </TouchableOpacity>
          </>
        ) : (
          <ActivityIndicator color={Colors.primary} size="large" style={{ marginTop: 24 }} />
        )}
      </View>
    </SafeAreaView>
  );
}
