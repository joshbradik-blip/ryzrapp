import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, Alert, ActivityIndicator, Platform } from 'react-native';
import * as AppleAuthentication from 'expo-apple-authentication';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '../../store/authStore';
import {
  isAppleSignInAvailable,
  isGoogleSignInConfigured,
  SocialAuthCancelled,
  SocialAuthUnavailable,
} from '../../lib/socialAuth';
import { Colors, BorderRadius } from '../../constants/theme';
import { logFunnelStep } from '../../lib/funnel';

const BUTTON_HEIGHT = 54;

export interface SocialProviders {
  apple: boolean;
  google: boolean;
}

/** Which ways in this build and phone offer. */
export function useSocialProviders(): SocialProviders {
  // Assumed on iPhone until iOS says otherwise, so the screen doesn't jump.
  const [apple, setApple] = useState(Platform.OS === 'ios');
  useEffect(() => {
    let active = true;
    isAppleSignInAvailable().then((ok) => { if (active) setApple(ok); });
    return () => { active = false; };
  }, []);
  return { apple, google: isGoogleSignInConfigured() };
}

interface Props {
  /** Drives the Apple button wording and the funnel events. */
  context: 'login' | 'signup';
  /** Disables both buttons while the email/password form is busy. */
  disabled?: boolean;
  /** From `useSocialProviders`, so the screen and the buttons agree. */
  providers: SocialProviders;
  /** Offered when a provider can't open on this phone. */
  onUseEmail: () => void;
}

/** The Apple and Google buttons. Laid out by AuthLayout, which owns the gaps. */
export function SocialAuthButtons({ context, disabled, providers, onUseEmail }: Props) {
  const [busy, setBusy] = useState<'apple' | 'google' | null>(null);
  const { signInWithApple, signInWithGoogle } = useAuthStore();

  const run = async (provider: 'apple' | 'google') => {
    setBusy(provider);
    const startedAt = Date.now();
    logFunnelStep('social_signin_started', { provider, context }, false);
    try {
      if (provider === 'apple') await signInWithApple();
      else await signInWithGoogle();
      logFunnelStep('social_signin_completed', { provider, context }, false);
    } catch (e: any) {
      // Backing out of the provider sheet is a normal action, not an error —
      // so it stays silent for the user. It is still recorded, because a
      // provider misconfigured for this build fails in a cancellation-shaped
      // way, and without the code the two are identical from the outside.
      if (e instanceof SocialAuthCancelled) {
        logFunnelStep('social_signin_cancelled', { provider, context, code: e.code }, false);
        return;
      }
      logFunnelStep(
        'social_signin_failed',
        {
          provider,
          context,
          code: String(e?.code ?? 'none'),
          // Truncated: this lands in a jsonb column and a provider message is
          // for diagnosis, not storage.
          message: String(e instanceof SocialAuthUnavailable ? e.providerMessage : e?.message ?? '').slice(0, 180),
          // These two tell App Review apart from people: its devices run the
          // newest iOS and fail before a sheet could have appeared. See
          // docs/social-sign-in-setup.md before reading failures as a bug.
          os_version: String(Platform.Version),
          ms: Date.now() - startedAt,
        },
        false,
      );
      if (e instanceof SocialAuthUnavailable) {
        Alert.alert('Use your email instead', e.message, [
          { text: 'Not now', style: 'cancel' },
          { text: 'Use email', onPress: onUseEmail },
        ]);
        return;
      }
      Alert.alert(
        provider === 'apple' ? 'Apple Sign-In Failed' : 'Google Sign-In Failed',
        e?.message ?? 'Please try again.',
      );
    } finally {
      setBusy(null);
    }
  };

  const locked = !!busy || !!disabled;

  return (
    <>
      {providers.apple && (
        <View
          pointerEvents={locked ? 'none' : 'auto'}
          style={{ opacity: locked && busy !== 'apple' ? 0.5 : 1 }}
        >
          {busy === 'apple' ? (
            <SocialButtonShell background="#FFFFFF">
              <ActivityIndicator color="#1F1F1F" />
            </SocialButtonShell>
          ) : (
            <AppleAuthentication.AppleAuthenticationButton
              buttonType={
                context === 'signup'
                  ? AppleAuthentication.AppleAuthenticationButtonType.SIGN_UP
                  : AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN
              }
              buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.WHITE}
              cornerRadius={BorderRadius.lg}
              style={{ height: BUTTON_HEIGHT, width: '100%' }}
              onPress={() => run('apple')}
            />
          )}
        </View>
      )}

      {providers.google && (
        <TouchableOpacity
          onPress={() => run('google')}
          disabled={locked}
          activeOpacity={0.85}
          accessibilityRole="button"
          style={{ opacity: locked && busy !== 'google' ? 0.5 : 1 }}
        >
          <SocialButtonShell background="#FFFFFF">
            {busy === 'google' ? (
              <ActivityIndicator color="#1F1F1F" />
            ) : (
              <>
                <Ionicons name="logo-google" size={20} color="#1F1F1F" />
                <Text style={{ color: '#1F1F1F', fontSize: 20, fontWeight: '600' }}>
                  {context === 'signup' ? 'Sign up with Google' : 'Sign in with Google'}
                </Text>
              </>
            )}
          </SocialButtonShell>
        </TouchableOpacity>
      )}
    </>
  );
}

/** Shared frame so the Google button lines up with Apple's native one. */
function SocialButtonShell({
  background,
  children,
}: {
  background: string;
  children: React.ReactNode;
}) {
  return (
    <View
      style={{
        height: BUTTON_HEIGHT,
        borderRadius: BorderRadius.lg,
        backgroundColor: background,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
      }}
    >
      {children}
    </View>
  );
}
