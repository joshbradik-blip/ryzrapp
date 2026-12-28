import React, { useState } from 'react';
import { Alert, View } from 'react-native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { AuthStackParamList } from '../../types';
import { GradientButton } from '../../components/ui/GradientButton';
import { Input } from '../../components/ui/Input';
import { AuthLayout } from '../../components/auth/AuthLayout';
import { useAuthStore } from '../../store/authStore';
import { setPendingReferralCode } from '../../lib/referrals';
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
  const [emailOpen, setEmailOpen] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const { signUp, loading } = useAuthStore();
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
    <AuthLayout
      context="signup"
      title="Let's get you started"
      line="Pick the easiest way in. Then I'll help you set up your plan."
      emailTitle="Create your account"
      email={emailOpen}
      onEmail={(open) => {
        setEmailOpen(open);
        if (open) logFunnelStep('signup_email_opened');
      }}
      onBack={() => navigation.goBack()}
      busy={loading}
      swapText="Already have an account?"
      swapAction="Log in"
      onSwap={() => navigation.navigate('Login')}
    >
      <Input
        label="Your name"
        value={name}
        onChangeText={setName}
        placeholder="First name is fine"
        autoCapitalize="words"
        autoComplete="name"
        textContentType="name"
        error={errors.name}
      />
      <Input
        label="Email"
        value={email}
        onChangeText={setEmail}
        placeholder="you@email.com"
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        textContentType="emailAddress"
        error={errors.email}
      />
      <Input
        label="Password"
        value={password}
        onChangeText={setPassword}
        placeholder="8+ characters"
        autoCapitalize="none"
        autoComplete="new-password"
        textContentType="newPassword"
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
    </AuthLayout>
  );
}
