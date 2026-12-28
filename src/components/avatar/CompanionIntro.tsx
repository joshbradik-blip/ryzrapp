import React, { useEffect, useRef, useState } from 'react';
import { Animated, KeyboardAvoidingView, Modal, Platform, ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { BorderRadius, Colors, Fonts } from '../../constants/theme';
import { GradientButton } from '../ui/GradientButton';
import { SectionLabel } from '../ui/SectionLabel';
import { STAGES, characterById } from '../../lib/avatar';
import { avatarTransitionUrl } from '../../lib/avatarMedia';
import { trackEvent } from '../../lib/funnel';
import { CompanionState, useAvatarStore, useMoodRules } from '../../store/avatarStore';
import { CharacterChoices } from './CharacterChoices';
import { CompanionArt } from './CompanionArt';
import { CompanionMoment } from './CompanionMoment';

interface Props {
  visible: boolean;
  avatar: CompanionState;
  onDone: () => void;
}

/**
 * The first time the launch screen opens with the companion: pick one of the three eggs,
 * hear that it hatches after the first workout, and name it (optional — the
 * character's own name is used if skipped, and it can be renamed from the
 * avatar sheet any time).
 *
 * Users who already have workouts when this ships hatch right here, straight
 * after naming: the egg plays its hatch clip (or, until that clip exists,
 * swells into their creature) and the card behind takes over from there.
 */
export function CompanionIntro({ visible, avatar, onDone }: Props) {
  const character = useAvatarStore((s) => s.character);
  const setCharacter = useAvatarStore((s) => s.setCharacter);
  const setName = useAvatarStore((s) => s.setName);
  const completeIntro = useAvatarStore((s) => s.completeIntro);
  const setSeenStage = useAvatarStore((s) => s.setSeenStage);
  const markHatched = useAvatarStore((s) => s.markHatched);
  const maxLength = useMoodRules((s) => s.nameMaxLength);

  const [step, setStep] = useState<'pick' | 'name' | 'hatch'>('pick');
  const [draft, setDraft] = useState('');
  const [clipDone, setClipDone] = useState(false);
  const grow = useRef(new Animated.Value(0)).current;

  const hasWorkouts = avatar.lifetimeWorkouts > 0;
  const chosen = characterById(character);

  useEffect(() => {
    if (visible) trackEvent('avatar_intro_shown', { has_workouts: hasWorkouts }, true);
  }, [visible, hasWorkouts]);

  // Without a hatch clip, the egg swells and gives way to the creature.
  useEffect(() => {
    if (step !== 'hatch' || !clipDone) return;
    Animated.spring(grow, { toValue: 1, friction: 5, useNativeDriver: true }).start();
  }, [step, clipDone, grow]);

  const finish = () => {
    // Whatever stage it is already at has been seen here, so the card does
    // not celebrate it again; any milestones already earned are not replayed.
    setSeenStage(avatar.stage.index);
    completeIntro(avatar.milestones.earned.length);
    onDone();
  };

  const confirmName = (skip: boolean) => {
    if (!skip && draft.trim()) {
      setName(draft);
      trackEvent('avatar_named', { character, source: 'intro' });
    } else {
      setName(null);
    }
    if (hasWorkouts) {
      markHatched();
      trackEvent('avatar_hatched', { character, source: 'intro' });
      setStep('hatch');
    } else {
      finish();
    }
  };

  const name = draft.trim() || chosen.name;
  const size = 220;

  return (
    <Modal visible={visible} animationType="fade" transparent onRequestClose={() => {}}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <View style={{ flex: 1, backgroundColor: '#000000D9', justifyContent: 'center', padding: 16 }}>
          <View style={{
            backgroundColor: Colors.background,
            borderRadius: BorderRadius.xl,
            borderWidth: 1,
            borderColor: Colors.border,
            maxHeight: '92%',
          }}>
            <ScrollView contentContainerStyle={{ padding: 20, gap: 14 }} keyboardShouldPersistTaps="handled">
              {step === 'pick' && (
                <>
                  <SectionLabel>Your companion</SectionLabel>
                  <Text style={{ color: Colors.text, fontFamily: Fonts.black, fontSize: 26, lineHeight: 30 }}>Pick your egg</Text>
                  <Text style={{ color: Colors.textSecondary, fontFamily: Fonts.regular, fontSize: 15, lineHeight: 21 }}>
                    {hasWorkouts
                      ? "You've already put the work in, so it's ready to hatch."
                      : 'It hatches after your first workout, then grows as you train.'}
                  </Text>
                  <CharacterChoices
                    selected={character}
                    onSelect={setCharacter}
                    stage={STAGES[0]}
                    mood="new"
                    glow={1}
                    artSize={80}
                  />
                  <GradientButton title="Next" onPress={() => setStep('name')} />
                </>
              )}

              {step === 'name' && (
                <>
                  <View style={{ alignItems: 'center' }}>
                    <CompanionArt character={character} stage={STAGES[0]} mood="new" glow={1} size={140} radius={BorderRadius.xl} />
                  </View>
                  <Text style={{ color: Colors.text, fontFamily: Fonts.black, fontSize: 24, textAlign: 'center' }}>Name it</Text>
                  <TextInput
                    value={draft}
                    onChangeText={setDraft}
                    placeholder={chosen.name}
                    placeholderTextColor={Colors.muted}
                    maxLength={maxLength}
                    autoFocus
                    returnKeyType="done"
                    onSubmitEditing={() => confirmName(false)}
                    accessibilityLabel="Companion name"
                    style={{
                      minHeight: 52, borderRadius: 14, borderWidth: 1, borderColor: Colors.border,
                      backgroundColor: Colors.surface, color: Colors.text, fontFamily: Fonts.bold,
                      fontSize: 20, textAlign: 'center', paddingHorizontal: 14,
                    }}
                  />
                  <Text style={{ color: Colors.muted, fontFamily: Fonts.regular, fontSize: 12, textAlign: 'center' }}>
                    You can rename it any time by tapping it on Today.
                  </Text>
                  <GradientButton title={hasWorkouts ? 'Hatch it' : `Meet ${name}`} onPress={() => confirmName(false)} />
                  <TouchableOpacity onPress={() => confirmName(true)} accessibilityRole="button" style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
                    <Text style={{ color: Colors.textSecondary, fontFamily: Fonts.bold, fontSize: 15 }}>{`Skip — call it ${chosen.name}`}</Text>
                  </TouchableOpacity>
                </>
              )}

              {step === 'hatch' && (
                <>
                  <View style={{ alignItems: 'center' }}>
                    <View style={{ width: size, height: size }}>
                      {/* The egg, until the clip ends (or is missing). */}
                      <Animated.View style={{ position: 'absolute', opacity: grow.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }}>
                        <CompanionArt character={character} stage={STAGES[0]} mood="new" glow={1} size={size} radius={BorderRadius.xl} crack={1} />
                      </Animated.View>
                      <Animated.View style={{
                        position: 'absolute',
                        opacity: grow,
                        transform: [{ scale: grow.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }],
                      }}>
                        <CompanionArt
                          character={character}
                          stage={avatar.stage}
                          mood="fired_up"
                          glow={1}
                          size={size}
                          radius={BorderRadius.xl}
                          gear={avatar.milestones.earned.map((m) => m.id)}
                        />
                      </Animated.View>
                      {!clipDone && (
                        <CompanionMoment
                          url={avatarTransitionUrl(character, 'egg', 'hatchling')}
                          size={size}
                          radius={BorderRadius.xl}
                          onDone={() => setClipDone(true)}
                        />
                      )}
                    </View>
                  </View>
                  <Text style={{ color: Colors.text, fontFamily: Fonts.black, fontSize: 26, textAlign: 'center' }}>
                    {`${name} hatched!`}
                  </Text>
                  <Text style={{ color: Colors.textSecondary, fontFamily: Fonts.regular, fontSize: 15, textAlign: 'center', lineHeight: 21 }}>
                    {avatar.stage.index > 0
                      ? `Thanks to your ${avatar.lifetimeWorkouts} ${avatar.lifetimeWorkouts === 1 ? 'workout' : 'workouts'}, it's already a ${avatar.stageName}.`
                      : 'Train again and watch it grow.'}
                  </Text>
                  <GradientButton title="Let's go" onPress={finish} disabled={!clipDone} />
                </>
              )}
            </ScrollView>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
