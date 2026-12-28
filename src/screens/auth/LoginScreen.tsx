import React, { useState } from 'react';
import { Alert, Text, TouchableOpacity, View } from 'react-native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { AuthStackParamList } from '../../types';
import { GradientButton } from '../../components/ui/GradientButton';
import { Input } from '../../components/ui/Input';
import { AuthLayout } from '../../components/auth/AuthLayout';
import { useAuthStore } from '../../store/authStore';
import { supabase } from '../../lib/supabase';
import { Colors, Fonts } from '../../constants/theme';
import { logFunnelStep } from '../../lib/funnel';

type Props = {
  navigation: NativeStackNavigationProp<AuthStackParamList, 'Login'>;
};

export function LoginScreen({ navigation }: Props) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [emailOpen, setEmailOpen] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const { signIn, loading } = useAuthStore();

  const handleForgotPassword = async () => {
    if (!email.trim()) {
      Alert.alert('Enter your email', 'Please enter your email address first.');
      return;
    }
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: 'ryzr://reset-password',
    });
    if (error) {
      Alert.alert('Something went wrong', 'Could not send the reset email. Check your connection and try again.');
      return;
    }
    Alert.alert('Check your email', `If an account exists for ${email.trim()}, a password reset link is on its way.`);
  };

  const validate = () => {
    const errs: Record<string, string> = {};
    if (!email.trim()) errs.email = 'Email is required';
    if (!password) errs.password = 'Password is required';
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleLogin = async () => {
    if (!validate()) return;
    try {
      await signIn(email.trim(), password);
      logFunnelStep('login_completed');
    } catch (e: any) {
      Alert.alert('Login Failed', e.message ?? 'Invalid email or password.');
    }
  };

  return (
    <AuthLayout
      context="login"
      title="Welcome back"
      line="Use the same way you signed up, so I can find your plan."
      emailTitle="Log in with email"
      email={emailOpen}
      onEmail={setEmailOpen}
      onBack={() => navigation.goBack()}
      busy={loading}
      swapText="New to RYZR?"
      swapAction="Sign up"
      onSwap={() => navigation.navigate('SignUp')}
    >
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
        placeholder="Your password"
        autoCapitalize="none"
        autoComplete="current-password"
        textContentType="password"
        secureToggle
        error={errors.password}
      />

      <TouchableOpacity
        onPress={handleForgotPassword}
        accessibilityRole="button"
        style={{ alignSelf: 'flex-end', minHeight: 44, justifyContent: 'center' }}
      >
        <Text style={{ color: Colors.primary, fontFamily: Fonts.bold, fontSize: 15 }}>Forgot password?</Text>
      </TouchableOpacity>

      <View style={{ marginTop: 8 }}>
        <GradientButton title="Log In" onPress={handleLogin} loading={loading} />
      </View>
    </AuthLayout>
  );
}
