import React, { useCallback, useEffect, useState } from 'react';
import {
  BackHandler,
  ScrollView,
  StatusBar,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as SecureStore from 'expo-secure-store';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { BorderRadius, Colors, Fonts } from '../../constants/theme';
import { useIntroStore } from '../../store/introStore';
import { useAvatarStore } from '../../store/avatarStore';
import { logFunnelStep, useFunnelStep } from '../../lib/funnel';
import { CHARACTERS, STAGES, characterById } from '../../lib/avatar';
import { CompanionArt } from '../../components/avatar/CompanionArt';
import { CharacterChoices } from '../../components/avatar/CharacterChoices';
import { GradientButton } from '../../components/ui/GradientButton';
import { SectionLabel } from '../../components/ui/SectionLabel';
import type { RootStackParamList } from '../../types';

// The welcome is the companion's: the buddies explain the app. Two steps, one
// idea each, written for someone who has never used a fitness app:
//   1. Meet the buddies — what they are and why they are here.
//   2. Pick one.
// Then sign-up. Everything scales with the phone's text size: no fixed
// heights around text, and every button is far above the 44pt minimum.

// Shown as cubs: an egg says nothing about what the creature becomes.
const SHOWCASE_STAGE = STAGES[2];

type Point = { icon: React.ComponentProps<typeof Ionicons>['name']; color: string; text: string };

const POINTS: Point[] = [
  { icon: 'flame', color: Colors.primary, text: 'Every workout helps your buddy grow, from an egg all the way to a Titan.' },
  { icon: 'moon', color: Colors.ice, text: 'Miss a couple of days and it gets tired.' },
  { icon: 'trending-down', color: Colors.danger, text: 'Stay away for two whole weeks and it shrinks back a stage.' },
  { icon: 'barbell', color: Colors.text, text: 'RYZR plans your workouts, shows you every exercise, and coaches you as you go.' },
];

type Props = NativeStackScreenProps<RootStackParamList, 'Intro'>;

export default function IntroScreen(_props: Props) {
  const { markSeen } = useIntroStore();
  const character = useAvatarStore((s) => s.character);
  const setCharacter = useAvatarStore((s) => s.setCharacter);
  const [step, setStep] = useState<0 | 1>(0);
  const { width } = useWindowDimensions();

  useFunnelStep('intro_viewed');

  // Android back on step 2 returns to step 1 instead of leaving the app.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (step === 1) {
        setStep(0);
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [step]);

  const finish = useCallback(async () => {
    logFunnelStep('intro_completed');
    await SecureStore.setItemAsync('intro_seen', 'true');
    markSeen();
  }, [markSeen]);

  // Three across with 16pt gutters and 10pt gaps.
  const trio = Math.floor((Math.min(width, 520) - 32 - 20) / 3);
  const chosen = characterById(character);

  return (
    <View style={{ flex: 1, backgroundColor: Colors.background }}>
      <StatusBar barStyle="light-content" backgroundColor={Colors.background} />
      <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
        <ScrollView
          contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 16, paddingBottom: 24 }}
          showsVerticalScrollIndicator={false}
        >
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <SectionLabel>{step === 0 ? 'Welcome to RYZR' : 'Choose your buddy'}</SectionLabel>
            <Text style={{ color: Colors.textSecondary, fontFamily: Fonts.mono, fontSize: 13 }}>
              STEP {step + 1} OF 2
            </Text>
          </View>

          {step === 0 ? (
            <>
              <Text style={{ color: Colors.text, fontFamily: Fonts.black, fontSize: 34, lineHeight: 40 }}>
                Meet your workout buddy
              </Text>

              <View style={{ flexDirection: 'row', gap: 10, marginTop: 20 }}>
                {CHARACTERS.map((c) => (
                  <View key={c.id} style={{ alignItems: 'center' }}>
                    <CompanionArt
                      character={c.id}
                      stage={SHOWCASE_STAGE}
                      mood="content"
                      glow={1}
                      size={trio}
                      radius={BorderRadius.lg}
                    />
                    <Text style={{ color: Colors.text, fontFamily: Fonts.bold, fontSize: 17, marginTop: 8 }}>{c.name}</Text>
                  </View>
                ))}
              </View>

              <View style={{ gap: 14, marginTop: 24 }}>
                {POINTS.map((p) => (
                  <View
                    key={p.text}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 14,
                      backgroundColor: Colors.surface,
                      borderRadius: BorderRadius.lg,
                      borderWidth: 1,
                      borderColor: Colors.border,
                      padding: 14,
                    }}
                  >
                    <Ionicons name={p.icon} size={28} color={p.color} />
                    <Text style={{ flex: 1, color: Colors.text, fontFamily: Fonts.medium, fontSize: 18, lineHeight: 25 }}>
                      {p.text}
                    </Text>
                  </View>
                ))}
              </View>
            </>
          ) : (
            <>
              <Text style={{ color: Colors.text, fontFamily: Fonts.black, fontSize: 34, lineHeight: 40 }}>
                Which buddy is yours?
              </Text>
              <Text style={{ color: Colors.textSecondary, fontFamily: Fonts.regular, fontSize: 18, lineHeight: 25, marginTop: 8, marginBottom: 20 }}>
                Tap one to choose it. They all grow the same way, and you can switch any time in your Profile.
              </Text>
              <CharacterChoices
                selected={character}
                onSelect={setCharacter}
                stage={SHOWCASE_STAGE}
                artSize={104}
              />
            </>
          )}
        </ScrollView>

        <View style={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 12, gap: 8 }}>
          {step === 0 ? (
            <GradientButton title="Next" icon="arrow-forward" onPress={() => setStep(1)} />
          ) : (
            <>
              <GradientButton title={`Start with ${chosen.name}`} icon="arrow-forward" onPress={finish} />
              <TouchableOpacity
                onPress={() => setStep(0)}
                accessibilityRole="button"
                style={{ minHeight: 52, alignItems: 'center', justifyContent: 'center' }}
              >
                <Text style={{ color: Colors.textSecondary, fontFamily: Fonts.bold, fontSize: 18 }}>Back</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      </SafeAreaView>
    </View>
  );
}
