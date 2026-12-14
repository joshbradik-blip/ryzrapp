import React, { useEffect, useState } from 'react';
import { Modal, Platform, ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BorderRadius, Colors, Fonts } from '../../constants/theme';
import { SectionLabel } from '../ui/SectionLabel';
import { milestones as allMilestones } from '../../lib/avatarMood';
import type { MoodResult } from '../../lib/avatarMood';
import { Health } from '../../lib/health';
import { trackEvent } from '../../lib/funnel';
import { CompanionState, useAvatarStore, useMoodRules } from '../../store/avatarStore';
import { useWearablesStore } from '../../store/wearablesStore';
import { useAuthStore } from '../../store/authStore';
import { useProfileStore } from '../../store/profileStore';
import { CompanionArt } from './CompanionArt';
import { CompanionPicker } from './CompanionPicker';

interface Props {
  visible: boolean;
  onClose: () => void;
  avatar: CompanionState;
}

const HUB_ID = Platform.OS === 'ios' ? 'apple_health' : 'health_connect';

function moodTitle(m: MoodResult): string {
  if (m.variant === 'egg') return 'Waiting to hatch';
  if (m.recovering) return 'Recovering';
  return { new: 'Waiting to hatch', fired_up: 'Fired up', happy: 'Happy', content: 'Content', sleepy: 'Sleepy', cold: 'Cold' }[m.mood];
}

/** Why it feels this way, in one plain sentence. Never counts missed days. */
function moodWhy(m: MoodResult): string {
  switch (m.variant) {
    case 'egg': return 'Your companion hatches after your first workout.';
    case 'poor_night': return 'Your watch says last night was rough, so a lighter session might feel better today.';
    case 'poor_night_trained': return 'You trained on a short night. Great work. Rest is part of it.';
    case 'woke_up': return 'You came back after a break, and it woke right up.';
    case 'trained_today': return 'You trained today.';
    case 'hard_yesterday': return 'Yesterday was a big session. A lighter day helps you bounce back.';
    case 'cold': return 'It has gone quiet. One easy session wakes it up.';
    case 'missed': return 'A short session would wake it up.';
    case 'streak': return 'You have a streak going. Planned rest days never break it.';
    case 'yesterday': return 'You trained yesterday.';
    case 'two_days': return 'Rested and ready for the next one.';
  }
}

/**
 * Tapping the companion opens this: how it feels and why, the streak, what
 * it unlocks next and what it has earned. Also where it is renamed, and
 * where the user is asked — once, with a reason, never at launch — to let it
 * see how they slept.
 */
export function CompanionSheet({ visible, onClose, avatar }: Props) {
  const customName = useAvatarStore((s) => s.name);
  const setName = useAvatarStore((s) => s.setName);
  const declinedAt = useAvatarStore((s) => s.healthPromptDeclinedAt);
  const declineHealthPrompt = useAvatarStore((s) => s.declineHealthPrompt);
  const rules = useMoodRules();
  const connected = useWearablesStore((s) => s.connected.length > 0);
  const toggle = useWearablesStore((s) => s.toggle);
  const sync = useWearablesStore((s) => s.sync);
  const userId = useAuthStore((s) => s.session?.user?.id);
  const daysPerWeek = useProfileStore((s) => s.schedulePrefs?.days_per_week ?? null);

  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [picker, setPicker] = useState(false);
  const { moodInfo, milestones } = avatar;

  const cooledDown =
    !declinedAt || Date.now() - new Date(declinedAt).getTime() > rules.healthPromptCooldownDays * 86400000;
  const askHealth = !connected && Health.isAvailable() && cooledDown;

  useEffect(() => {
    if (visible && askHealth) trackEvent('avatar_health_prompt_shown', {}, true);
  }, [visible, askHealth]);

  const saveName = () => {
    setName(draft);
    if (draft.trim()) trackEvent('avatar_named', { character: avatar.character.id, source: 'rename' });
    setEditing(false);
  };

  const connectHealth = async () => {
    const result = await Health.requestPermissions();
    if (result === 'granted') {
      trackEvent('avatar_health_prompt_accepted', {});
      if (!useWearablesStore.getState().connected.includes(HUB_ID)) toggle(HUB_ID);
      if (userId) sync(userId);
    } else {
      declineHealthPrompt();
    }
  };

  const target = daysPerWeek ?? rules.quickStartDaysPerWeek;
  const earnedIds = new Set(milestones.earned.map((m) => m.id));

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: '#000000CC', justifyContent: 'flex-end' }}>
        <View style={{
          backgroundColor: Colors.background,
          borderTopLeftRadius: BorderRadius.xl,
          borderTopRightRadius: BorderRadius.xl,
          maxHeight: '90%',
          borderTopWidth: 1,
          borderColor: Colors.border,
        }}>
          <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 36, gap: 16 }} keyboardShouldPersistTaps="handled">
            {/* Who */}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
              <CompanionArt
                character={avatar.character.id}
                stage={avatar.stage}
                mood={avatar.mood}
                glow={avatar.glow}
                size={96}
                radius={BorderRadius.lg}
                gear={milestones.earned.map((m) => m.id)}
                animate={false}
              />
              <View style={{ flex: 1 }}>
                {editing ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <TextInput
                      value={draft}
                      onChangeText={setDraft}
                      placeholder={avatar.character.name}
                      placeholderTextColor={Colors.muted}
                      maxLength={rules.nameMaxLength}
                      autoFocus
                      returnKeyType="done"
                      onSubmitEditing={saveName}
                      accessibilityLabel="Companion name"
                      style={{
                        flex: 1, minHeight: 44, color: Colors.text, fontFamily: Fonts.bold, fontSize: 18,
                        borderBottomWidth: 1, borderColor: Colors.primary,
                      }}
                    />
                    <TouchableOpacity onPress={saveName} accessibilityRole="button" hitSlop={8} style={{ minHeight: 44, justifyContent: 'center' }}>
                      <Text style={{ color: Colors.primary, fontFamily: Fonts.bold, fontSize: 15 }}>Save</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <TouchableOpacity
                    onPress={() => { setDraft(customName ?? ''); setEditing(true); }}
                    accessibilityRole="button"
                    accessibilityLabel={`${avatar.name}. Rename`}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 }}
                  >
                    <Text style={{ color: Colors.text, fontFamily: Fonts.black, fontSize: 26, flexShrink: 1 }} numberOfLines={1}>
                      {avatar.name}
                    </Text>
                    <Ionicons name="pencil" size={16} color={Colors.muted} />
                  </TouchableOpacity>
                )}
                <Text style={{ color: Colors.textSecondary, fontFamily: Fonts.mono, fontSize: 12 }}>
                  {`${avatar.character.name.toUpperCase()} · ${avatar.stageName.toUpperCase()}`}
                </Text>
              </View>
            </View>

            {/* How it feels, and why */}
            <View style={{ backgroundColor: Colors.surface, borderRadius: BorderRadius.lg, borderWidth: 1, borderColor: Colors.border, padding: 14 }}>
              <SectionLabel>Today</SectionLabel>
              <Text style={{ color: Colors.text, fontFamily: Fonts.black, fontSize: 20, marginTop: 6 }}>{moodTitle(moodInfo)}</Text>
              <Text style={{ color: Colors.text, fontFamily: Fonts.medium, fontSize: 15, marginTop: 4 }}>{`“${avatar.moodLine}”`}</Text>
              <Text style={{ color: Colors.textSecondary, fontFamily: Fonts.regular, fontSize: 14, marginTop: 6, lineHeight: 19 }}>
                {moodWhy(moodInfo)}
              </Text>
              {!!moodInfo.reason && (
                <Text style={{ color: Colors.ice, fontFamily: Fonts.monoBold, fontSize: 11, marginTop: 8 }}>{moodInfo.reason.toUpperCase()}</Text>
              )}
            </View>

            {/* Streak */}
            <View style={{ flexDirection: 'row', gap: 12 }}>
              <View style={{ flex: 1, backgroundColor: Colors.surface, borderRadius: BorderRadius.lg, borderWidth: 1, borderColor: Colors.border, padding: 14 }}>
                <SectionLabel>Streak</SectionLabel>
                <Text style={{ color: Colors.text, fontFamily: Fonts.black, fontSize: 28, marginTop: 4 }}>{moodInfo.streak}</Text>
                <Text style={{ color: Colors.textSecondary, fontFamily: Fonts.regular, fontSize: 12, lineHeight: 16 }}>
                  {`Rest days don't break it while you're on track for ${target} a week.`}
                </Text>
              </View>
              <View style={{ flex: 1, backgroundColor: Colors.surface, borderRadius: BorderRadius.lg, borderWidth: 1, borderColor: Colors.border, padding: 14 }}>
                <SectionLabel>Workouts</SectionLabel>
                <Text style={{ color: Colors.text, fontFamily: Fonts.black, fontSize: 28, marginTop: 4 }}>{avatar.lifetimeWorkouts}</Text>
                <Text style={{ color: Colors.textSecondary, fontFamily: Fonts.regular, fontSize: 12, lineHeight: 16 }}>
                  {milestones.next && milestones.toNext !== null
                    ? `${milestones.toNext} more to unlock ${milestones.next.title.toLowerCase()}.`
                    : rules.showGear ? 'Everything unlocked.' : 'Every workout helps it grow.'}
                </Text>
              </View>
            </View>

            {/* Milestones: lifetime effort, never taken away. Hidden while the
                gear art is not live (rules.showGear), when only the hatch exists. */}
            {rules.showGear && (
            <View style={{ backgroundColor: Colors.surface, borderRadius: BorderRadius.lg, borderWidth: 1, borderColor: Colors.border, padding: 14, gap: 10 }}>
              <SectionLabel>Unlocks</SectionLabel>
              {allMilestones(rules).map((m) => {
                const earned = earnedIds.has(m.id);
                const next = milestones.next?.id === m.id;
                return (
                  <View key={m.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, opacity: earned || next ? 1 : 0.55 }}>
                    <View style={{
                      width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center',
                      backgroundColor: earned ? Colors.primary + '26' : Colors.surface3,
                      borderWidth: next ? 1 : 0, borderColor: Colors.primary,
                    }}>
                      <Ionicons name={earned ? 'checkmark' : 'lock-closed-outline'} size={16} color={earned ? Colors.primary : Colors.muted} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: Colors.text, fontFamily: Fonts.bold, fontSize: 15 }}>{m.title}</Text>
                      <Text style={{ color: Colors.textSecondary, fontFamily: Fonts.regular, fontSize: 13 }}>{m.detail}</Text>
                    </View>
                    <Text style={{ color: earned ? Colors.primary : Colors.textSecondary, fontFamily: Fonts.monoBold, fontSize: 11 }}>
                      {earned ? 'EARNED' : `${m.at} WORKOUTS`}
                    </Text>
                  </View>
                );
              })}
              <Text style={{ color: Colors.muted, fontFamily: Fonts.regular, fontSize: 12 }}>All looks are free. Gear stays even if a stage drops back.</Text>
            </View>
            )}

            {/* The one place sleep and recovery are asked for. */}
            {askHealth && (
              <View style={{ backgroundColor: Colors.surface, borderRadius: BorderRadius.lg, borderWidth: 1, borderColor: Colors.ice + '55', padding: 14, gap: 10 }}>
                <Text style={{ color: Colors.text, fontFamily: Fonts.bold, fontSize: 15 }}>Let your companion see how you slept</Text>
                <Text style={{ color: Colors.textSecondary, fontFamily: Fonts.regular, fontSize: 13, lineHeight: 18 }}>
                  {`Read-only sleep, HRV and resting heart rate from ${Platform.OS === 'ios' ? 'Apple Health' : 'Health Connect'}, so it can tell a tired day from a lazy one.`}
                </Text>
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <TouchableOpacity
                    onPress={connectHealth}
                    accessibilityRole="button"
                    style={{ flex: 1, minHeight: 44, borderRadius: 12, borderWidth: 1, borderColor: Colors.ice, alignItems: 'center', justifyContent: 'center' }}
                  >
                    <Text style={{ color: Colors.ice, fontFamily: Fonts.bold, fontSize: 15 }}>Connect</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={declineHealthPrompt}
                    accessibilityRole="button"
                    style={{ flex: 1, minHeight: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' }}
                  >
                    <Text style={{ color: Colors.textSecondary, fontFamily: Fonts.bold, fontSize: 15 }}>Not now</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}

            <View style={{ flexDirection: 'row', gap: 10 }}>
              <TouchableOpacity
                onPress={() => setPicker(true)}
                accessibilityRole="button"
                style={{ flex: 1, minHeight: 48, borderRadius: 14, borderWidth: 1, borderColor: Colors.border, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}
              >
                <Ionicons name="swap-horizontal" size={16} color={Colors.text} />
                <Text style={{ color: Colors.text, fontFamily: Fonts.bold, fontSize: 15 }}>Switch character</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={onClose}
                accessibilityRole="button"
                style={{ flex: 1, minHeight: 48, borderRadius: 14, backgroundColor: Colors.surface2, alignItems: 'center', justifyContent: 'center' }}
              >
                <Text style={{ color: Colors.text, fontFamily: Fonts.bold, fontSize: 15 }}>Done</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </View>
      <CompanionPicker visible={picker} onClose={() => setPicker(false)} avatar={avatar} />
    </Modal>
  );
}
