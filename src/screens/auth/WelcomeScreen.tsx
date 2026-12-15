import React from 'react';
import { View, Text, StatusBar, Image } from 'react-native';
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
          paddingTop: 72,
          paddingHorizontal: 32,
          justifyContent: 'space-between',
          paddingBottom: 60,
        }}
      >
        <View style={{ alignItems: 'center' }}>
          {/* Brand mark */}
          <Image
            source={require('../../../assets/icon.png')}
            style={{
              width: 96,
              height: 96,
              borderRadius: 22,
              marginBottom: 24,
            }}
          />

          <Text
            style={{
              fontSize: 48,
              fontWeight: '900',
              color: Colors.text,
              letterSpacing: 8,
              marginBottom: 16,
            }}
          >
            RYZR
          </Text>

          <Text
            style={{
              fontSize: 18,
              color: Colors.textSecondary,
              textAlign: 'center',
              lineHeight: 26,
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
            marginTop: 28,
            marginBottom: 24,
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
