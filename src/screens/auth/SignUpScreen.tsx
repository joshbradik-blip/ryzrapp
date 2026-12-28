import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { AuthStackParamList } from '../../types';
import { GradientButton } from '../../components/ui/GradientButton';
import { Input } from '../../components/ui/Input';
import { SocialAuthButtons } from '../../components/auth/SocialAuthButtons';
import { useAuthStore } from '../../store/authStore';
import { setPendingReferralCode } from '../../lib/referrals';
import { isGoogleSignInConfigured } from '../../lib/socialAuth';
import { CoachRyzPortrait } from '../../components/onboarding/CoachRyzPortrait';
import { Colors, Fonts } from '../../constants/theme';
import { logFunnelStep, useFunnelStep } from '../../lib/funnel';

type Props = {
  navigation: NativeStackNavigationProp<AuthStackParamList, 'SignUp'>;
};

export function SignUpScreen({ navigation }: Props) {
  useFunnelStep('signup_viewed');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const { signUp, loading } = useAuthStore();
  // Google leads on Android, where it is proven. On iPhone email stays first
  // until Apple and Google are confirmed on a real phone: the last real Apple
  // sign-in was Sep 2026. See docs/social-sign-in-setup.md.
  const googleFirst = Platform.OS === 'android' && isGoogleSignInConfigured();

  const validate = () => {
    const errs: Record<string, string> = {};
    if (!name.trim()) errs.name = 'Name is required';
    if (!email.trim() || !email.includes('@')) errs.email = 'Valid email required';
    if (password.length < 8) errs.password = 'Password must be at least 8 characters';
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSignUp = async () => {
    if (!validate()) return;
    logFunnelStep('signup_submitted');
    try {
      if (inviteCode.trim()) await setPendingReferralCode(inviteCode);
      await signUp(email.trim(), password, name.trim());
      logFunnelStep('signup_completed');
    } catch (e: any) {
      Alert.alert('Sign Up Failed', e.message ?? 'Please try again.');
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: Colors.background }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <SafeAreaView style={{ flex: 1 }}>
        <ScrollView
          contentContainerStyle={{ flexGrow: 1, padding: 24 }}
          keyboardShouldPersistTaps="handled"
        >
          <TouchableOpacity onPress={() => navigation.goBack()} style={{ marginBottom: 32 }}>
            <Text style={{ color: Colors.textSecondary, fontSize: 16 }}>← Back</Text>
          </TouchableOpacity>

          <Text style={{ fontSize: 32, fontWeight: '900', color: Colors.text, marginBottom: 8 }}>
            Create account
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 8, marginBottom: 28 }}>
            <CoachRyzPortrait size={64} />
            <Text style={{ flex: 1, color: Colors.text, fontFamily: Fonts.medium, fontSize: 16, lineHeight: 22 }}>
              {googleFirst
                ? "I'm Coach Ryz. Quickest way in is your Google account, with no new password. Then I'll help you set up."
                : "I'm Coach Ryz. Make your account here, then I'll help you set up the rest."}
            </Text>
          </View>

          {googleFirst && <SocialAuthButtons context="signup" disabled={loading} placement="top" />}

          <Input
            label="Your name"
            value={name}
            onChangeText={setName}
            placeholder="John Doe"
            autoCapitalize="words"
            error={errors.name}
          />
          <Input
            label="Email"
            value={email}
            onChangeText={setEmail}
            placeholder="you@email.com"
            keyboardType="email-address"
            autoCapitalize="none"
            error={errors.email}
          />
          <Input
            label="Password"
            value={password}
            onChangeText={setPassword}
            placeholder="8+ characters"
            secureToggle
            error={errors.password}
          />
          <Input
            label="Invite code (optional)"
            value={inviteCode}
            onChangeText={(t) => setInviteCode(t.toUpperCase())}
            placeholder="From a friend"
            autoCapitalize="characters"
            autoCorrect={false}
          />

          <View style={{ marginTop: 8 }}>
            <GradientButton
              title="Create Account"
              onPress={handleSignUp}
              loading={loading}
            />
          </View>

          {!googleFirst && <SocialAuthButtons context="signup" disabled={loading} />}

          <Text
            style={{
              color: Colors.muted,
              fontSize: 12,
              textAlign: 'center',
              marginTop: 16,
              lineHeight: 18,
            }}
          >
            By continuing you agree to our Terms of Service and Privacy Policy.
          </Text>

          <View style={{ flex: 1, justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 24, marginTop: 32 }}>
            <TouchableOpacity onPress={() => navigation.navigate('Login')}>
              <Text style={{ color: Colors.textSecondary, fontSize: 15 }}>
                Already have an account?{' '}
                <Text style={{ color: Colors.primary, fontWeight: '700' }}>Log in</Text>
              </Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </SafeAreaView>
    </KeyboardAvoidingView>
  );
}
