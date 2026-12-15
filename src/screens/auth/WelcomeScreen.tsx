import React from 'react';
import { View, Text, StatusBar, Image, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { AuthStackParamList } from '../../types';
import { Button } from '../../components/ui/Button';
import { GradientButton } from '../../components/ui/GradientButton';
import { Colors } from '../../constants/theme';
import { useFunnelStep } from '../../lib/funnel';

type Props = {
  navigation: NativeStackNavigationProp<AuthStackParamList, 'Welcome'>;
};

export function WelcomeScreen({ navigation }: Props) {
  useFunnelStep('auth_welcome_viewed');
  // Short screens (iPhone SE / small Androids) tighten the header so Coach
  // Ryz keeps a real card instead of shrinking to a strip.
  const compact = useWindowDimensions().height < 740;
  return (
    <View style={{ flex: 1, backgroundColor: Colors.background }}>
      <StatusBar barStyle="light-content" />

      {/* Hero gradient overlay */}
      <View
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: '60%',
          backgroundColor: Colors.surface,
          opacity: 0.5,
        }}
      />

      {/* Logo area */}
      <View
        style={{
          flex: 1,
          paddingTop: compact ? 40 : 72,
          paddingHorizontal: 32,
          justifyContent: 'space-between',
          paddingBottom: compact ? 32 : 60,
        }}
      >
        <View style={{ alignItems: 'center' }}>
          {/* Brand mark */}
          <Image
            source={require('../../../assets/icon.png')}
            style={{
              width: compact ? 56 : 96,
              height: compact ? 56 : 96,
              borderRadius: compact ? 14 : 22,
              marginBottom: compact ? 12 : 24,
            }}
          />

          <Text
            style={{
              fontSize: compact ? 34 : 48,
              fontWeight: '900',
              color: Colors.text,
              letterSpacing: compact ? 6 : 8,
              marginBottom: compact ? 6 : 16,
            }}
          >
            RYZR
          </Text>

          <Text
            style={{
              fontSize: compact ? 15 : 18,
              color: Colors.textSecondary,
              textAlign: 'center',
              lineHeight: compact ? 21 : 26,
              maxWidth: 280,
            }}
          >
            Workouts built around your goals, body, and gear.
          </Text>
        </View>

        {/* Coach Ryz, the brand mascot. Fills the space between the
            tagline and the CTAs; the bottom edge fades into the navy so the
            gym photo doesn't end in a hard line above the buttons. */}
        <View
          style={{
            flex: 1,
            marginTop: compact ? 16 : 28,
            marginBottom: compact ? 16 : 24,
            borderRadius: 24,
            overflow: 'hidden',
            backgroundColor: Colors.surface,
          }}
        >
          {/* Top-anchored at the photo's own aspect ratio (564×751), so his
              head is always in frame and shorter screens trim the torso
              instead of his face (resizeMode cover would crop the centre). */}
          <Image
            source={require('../../../assets/coach-ryz.jpg')}
            style={{ position: 'absolute', top: 0, left: 0, width: '100%', aspectRatio: 564 / 751 }}
            accessibilityRole="image"
            accessibilityLabel="Coach Ryz, your RYZR trainer"
          />
          <LinearGradient
            colors={['transparent', Colors.background]}
            style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: '35%' }}
            pointerEvents="none"
          />
        </View>

        <View style={{ gap: 12 }}>
          <GradientButton
            title="Get Started"
            onPress={() => navigation.navigate('SignUp')}
          />
          <Button
            title="I already have an account"
            onPress={() => navigation.navigate('Login')}
            variant="ghost"
            size="lg"
          />
        </View>
      </View>
    </View>
  );
}
