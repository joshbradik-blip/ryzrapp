import React, { useEffect, useRef } from 'react';
import { BackHandler, KeyboardAvoidingView, Linking, ScrollView, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useIsFocused } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { CoachRyzPortrait } from '../onboarding/CoachRyzPortrait';
import { PRIVACY_URL, TERMS_URL } from '../ui/SubscriptionTerms';
import { BorderRadius, Colors, Fonts } from '../../constants/theme';
import { SocialAuthButtons, useSocialProviders } from './SocialAuthButtons';

interface Props {
  context: 'login' | 'signup';
  title: string;
  line: string;
  emailTitle: string;
  /** Showing the email form rather than the ways in. */
  email: boolean;
  onEmail: (open: boolean) => void;
  onBack: () => void;
  busy: boolean;
  /** The email form. */
  children: React.ReactNode;
  /** The other screen: "Already have an account? Log in". */
  swapText: string;
  swapAction: string;
  onSwap: () => void;
}

/**
 * Sign up and log in, in two steps: pick a way in (Apple, Google or email, all
 * on one screen without scrolling), then the email form only for those who
 * chose it. Falls straight to the form on a build with no providers.
 */
export function AuthLayout({ context, title, line, emailTitle, email, onEmail, onBack, busy, children, swapText, swapAction, onSwap }: Props) {
  const providers = useSocialProviders();
  const choices = providers.apple || providers.google;
  const form = email || !choices;
  // An iPhone SE still fits every choice without scrolling.
  const compact = useWindowDimensions().height < 700;
  const scroll = useRef<ScrollView>(null);

  const go = (open: boolean) => {
    scroll.current?.scrollTo({ y: 0, animated: false });
    onEmail(open);
  };

  // Android's back button leaves the email form before it leaves the screen.
  const canReturn = useIsFocused() && form && choices;
  useEffect(() => {
    if (!canReturn) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { onEmail(false); return true; });
    return () => sub.remove();
  }, [canReturn, onEmail]);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: Colors.background }}>
      {/* Padding on Android too: the app is edge-to-edge, so the window does not
          shrink for the keyboard by itself. */}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <TouchableOpacity
          onPress={form && choices ? () => go(false) : onBack}
          accessibilityRole="button"
          accessibilityLabel="Back"
          style={{ width: 48, height: 48, marginLeft: 12, alignItems: 'center', justifyContent: 'center' }}
        >
          <Ionicons name="chevron-back" size={28} color={Colors.text} />
        </TouchableOpacity>
        <ScrollView
          ref={scroll}
          contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 24, paddingBottom: 20 }}
          keyboardShouldPersistTaps="handled"
        >
          {form ? (
            <>
              <Text accessibilityRole="header" style={{ color: Colors.text, fontFamily: Fonts.black, fontSize: 30, lineHeight: 36, marginTop: 8, marginBottom: 24 }}>
                {emailTitle}
              </Text>
              {children}
            </>
          ) : (
            <>
              <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 16 }}>
                <CoachRyzPortrait size={compact ? 88 : 128} />
                <Text accessibilityRole="header" style={{ color: Colors.text, fontFamily: Fonts.black, fontSize: 30, lineHeight: 36, textAlign: 'center', marginTop: 20 }}>
                  {title}
                </Text>
                <Text style={{ color: Colors.textSecondary, fontFamily: Fonts.regular, fontSize: 17, lineHeight: 24, textAlign: 'center', marginTop: 8, maxWidth: 320 }}>
                  {line}
                </Text>
              </View>
              <View style={{ gap: 12 }}>
                <SocialAuthButtons context={context} providers={providers} disabled={busy} onUseEmail={() => go(true)} />
                <TouchableOpacity
                  onPress={() => go(true)}
                  disabled={busy}
                  activeOpacity={0.85}
                  accessibilityRole="button"
                  style={{
                    height: 54, borderRadius: BorderRadius.lg, borderWidth: 1.5, borderColor: Colors.border, backgroundColor: Colors.surface,
                    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10,
                  }}
                >
                  <Ionicons name="mail-outline" size={20} color={Colors.text} />
                  <Text style={{ color: Colors.text, fontFamily: Fonts.bold, fontSize: 18 }}>
                    {context === 'signup' ? 'Sign up with email' : 'Log in with email'}
                  </Text>
                </TouchableOpacity>
              </View>
            </>
          )}

          {context === 'signup' && (
            <Text style={{ color: Colors.muted, fontFamily: Fonts.regular, fontSize: 13, lineHeight: 19, textAlign: 'center', marginTop: 18 }}>
              By continuing you agree to our{' '}
              <Text onPress={() => Linking.openURL(TERMS_URL).catch(() => {})} accessibilityRole="link" style={{ color: Colors.ice }}>Terms of Service</Text>
              {' '}and{' '}
              <Text onPress={() => Linking.openURL(PRIVACY_URL).catch(() => {})} accessibilityRole="link" style={{ color: Colors.ice }}>Privacy Policy</Text>.
            </Text>
          )}

          <TouchableOpacity onPress={onSwap} accessibilityRole="button" style={{ minHeight: 48, alignItems: 'center', justifyContent: 'center', marginTop: 10 }}>
            <Text style={{ color: Colors.textSecondary, fontFamily: Fonts.regular, fontSize: 16 }}>
              {swapText}{' '}
              <Text style={{ color: Colors.primary, fontFamily: Fonts.bold }}>{swapAction}</Text>
            </Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
