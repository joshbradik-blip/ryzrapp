import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StatusBar,
  StyleSheet,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { TodayStackParamList } from '../../types';
import { firstNameOf, useProfileStore } from '../../store/profileStore';
import { useWorkoutStore } from '../../store/workoutStore';
import { useSubscriptionStore } from '../../store/subscriptionStore';
import { useHistoryStore } from '../../store/historyStore';
import { useAuthStore } from '../../store/authStore';
import { Ionicons } from '@expo/vector-icons';
import { GradientButton } from '../../components/ui/GradientButton';
import { BorderRadius, Colors, Fonts } from '../../constants/theme';
import { useFunnelStep } from '../../lib/funnel';
import { CoachChatSheet } from './CoachChatSheet';
import { useOpenMembership } from '../../lib/openMembership';
import { usePremiumPrompt } from '../../lib/usePremiumPrompt';
import { TodayBento } from '../../components/today/TodayBento';
import { WeekStrip } from '../../components/today/WeekStrip';
import { InjuryRiskCard } from '../../components/today/InjuryRiskCard';
import { ProgramSections } from '../../components/today/ProgramSections';
import { useAvatar, useAvatarStore } from '../../store/avatarStore';
import { CompanionArt } from '../../components/avatar/CompanionArt';
import { CompanionIntro } from '../../components/avatar/CompanionIntro';
import { CompanionSheet } from '../../components/avatar/CompanionSheet';
import { fetchPrograms } from '../../lib/programs';
import type { WorkoutProgram } from '../../types';
import { useSettingsStore } from '../../store/settingsStore';
import { EnergyBalanceCard } from '../../components/nutrition/EnergyBalanceCard';
import { useWearablesStore } from '../../store/wearablesStore';
import { useNutritionStore } from '../../store/nutritionStore';
import { Health } from '../../lib/health';
import { computeEnergyBalance, sumEntries, localDayKey } from '../../lib/nutrition';
import { readinessPromptContext } from '../../lib/readiness';
import { assessInjuryRisk } from '../../lib/injuryRisk';
import {
  ensureNotificationPermissions,
  preferredTimeToClock,
  scheduleDailyCoachNotification,
  scheduleStreakNudge,
  cancelStreakNudge,
} from '../../lib/notifications';
import { generateWorkoutPlan, generatePreWorkoutChallenge, generateDailyCoachMessage } from '../../lib/anthropic';
import { getOrGenerateCoachNotice } from '../../lib/coachNotices';
import { useFormCoachEnabled } from '../../lib/featureFlags';

export function TodayScreen() {
  const formCoachEnabled = useFormCoachEnabled();
  // End of funnel: the user is in the app and can train.
  useFunnelStep('activated_home_viewed');
  const navigation = useNavigation<NativeStackNavigationProp<TodayStackParamList>>();
  const { profile, injuries, disabilities, schedulePrefs, goals, equipment } = useProfileStore();
  const {
    todayWorkout, workouts, currentWorkoutIndex,
    setWorkouts, setTodayWorkout, selectWorkout,
    pendingCoachMessages, addPendingCoachMessage,
    lastCoachMessageDate, setLastCoachMessageDate,
  } = useWorkoutStore();
  const { isPremium } = useSubscriptionStore();
  const userId = useAuthStore((s) => s.session?.user?.id);
  const { currentStreak, longestStreak, totalSessions, thisWeekSessions, sessions, sets, loaded, fetchHistory } = useHistoryStore();
  const avatar = useAvatar();
  const readiness = useWearablesStore((s) => s.readiness);
  const wearableToday = useWearablesStore((s) => s.today);
  const nutritionEntries = useNutritionStore((s) => s.entries);
  const riskSignals = useMemo(() => assessInjuryRisk(), [sets, injuries]);
  const [chatOpen, setChatOpen] = useState(false);
  const [companionOpen, setCompanionOpen] = useState(false);
  // The first-open pop-up waits for real history, so someone who already
  // trains is never shown "hatches after your first workout".
  const introSeenAt = useAvatarStore((s) => s.introSeenAt);
  const showIntro = loaded && useAvatarStore.persist.hasHydrated() && !introSeenAt;
  // After the user scrolls past the companion card it shrinks to a badge,
  // giving the workout the space back.
  const [collapsed, setCollapsed] = useState(false);

  // When the mood carries a nudge (a lighter day while recovering, a short
  // session after missed days), the session card offers that first. It never
  // replaces or hides the planned workout.
  const nudge = avatar.moodInfo.nudge;
  const [programs, setPrograms] = useState<WorkoutProgram[]>([]);
  useEffect(() => {
    if (!nudge || programs.length > 0) return;
    let alive = true;
    fetchPrograms().then((p) => { if (alive) setPrograms(p); }).catch(() => {});
    return () => { alive = false; };
  }, [nudge, programs.length]);
  const suggestion = useMemo(() => {
    if (!nudge || programs.length === 0) return null;
    const byLength = [...programs].sort((a, b) => a.durationMin - b.durationMin);
    if (nudge === 'lighter') {
      return byLength.find((p) => /flex|mobil|stretch|recover|balance|yoga/i.test(`${p.category} ${p.name}`)) ?? byLength[0];
    }
    return byLength[0];
  }, [nudge, programs]);
  const [regenerating, setRegenerating] = useState(false);

  const openMembership = useOpenMembership();
  const promptPremium = usePremiumPrompt();
  // Feature gates show a prompt; the plain Upgrade banner opens Membership directly.
  const openPremium = (feature?: string) => (feature ? promptPremium(feature) : openMembership('Today Upgrade'));

  const handleRegenerate = async () => {
    if (!isPremium) {
      openPremium('Unlimited Plan Regeneration');
      return;
    }
    if (!profile || !schedulePrefs) {
      Alert.alert('Profile incomplete', 'Complete your profile before regenerating a plan.');
      return;
    }
    Alert.alert('Regenerate workout?', "We'll build you a fresh plan based on your current profile.", [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Regenerate',
        onPress: async () => {
          setRegenerating(true);
          try {
            const newWorkouts = await generateWorkoutPlan({
              profile, injuries, disabilities, schedule: schedulePrefs, goals, equipment,
              readiness: useWearablesStore.getState().readiness,
            });
            setWorkouts(newWorkouts);
            if (newWorkouts.length > 0) setTodayWorkout(newWorkouts[0]);
            Alert.alert('Done!', 'Your new workout plan is ready.');
          } catch {
            Alert.alert('Error', 'Could not generate a new plan. Try again in a moment.');
          } finally {
            setRegenerating(false);
          }
        },
      },
    ]);
  };

  // Generate daily encouragement + pre-workout challenge once per calendar day.
  // Messages queue as a badge on the Ask Me button — fallback for users without notifications.
  useEffect(() => {
    if (!profile?.name) return;
    const today = new Date().toDateString();
    if (lastCoachMessageDate === today) return;

    const generate = async () => {
      try {
        const readinessCtx = readinessPromptContext(useWearablesStore.getState().readiness);
        const [daily, challenge] = await Promise.all([
          generateDailyCoachMessage(profile.name, todayWorkout?.name, readinessCtx),
          todayWorkout
            ? generatePreWorkoutChallenge(
                profile.name,
                todayWorkout.name,
                todayWorkout.exercises.map((e) => e.exercise.name),
                readinessCtx
              )
            : Promise.resolve(''),
        ]);
        if (daily) addPendingCoachMessage(daily);
        if (challenge) addPendingCoachMessage(challenge);
        setLastCoachMessageDate(today);
        // Push the coach message at the user's preferred training time too —
        // in-app badges only reach people who already opened the app.
        if (daily && (await ensureNotificationPermissions())) {
          const { hour, minute } = preferredTimeToClock(
            useProfileStore.getState().schedulePrefs?.preferred_time
          );
          scheduleDailyCoachNotification(hour, minute, daily);
        }
      } catch {
        // Silently ignore — non-critical background call
      }
    };

    generate();
  }, [profile?.name, todayWorkout?.id]);

  useEffect(() => {
    if (userId) {
      fetchHistory(userId);
      useNutritionStore.getState().fetchDay(userId);
      // Readiness: load synced history, then refresh from the OS hub if connected.
      const wearables = useWearablesStore.getState();
      wearables.loadHistory(userId);
      if (Health.isAvailable() && wearables.connected.length > 0) {
        wearables.sync(userId);
      }
    }
  }, [userId]);

  // Energy balance: food logged today vs calories burned. Shown as soon as
  // either side has a real number — food logged, or active calories synced from
  // the wearable. Gating it on food alone hid the burn half of the card (and
  // with it the only place active calories are used) until the user happened to
  // log a meal.
  const caloriesInToday = useMemo(() => sumEntries(nutritionEntries).calories, [nutritionEntries]);
  const energyBalance = useMemo(() => {
    if (!profile) return null;
    const activeToday = wearableToday?.date === localDayKey() ? wearableToday.activeCalories : null;
    if (caloriesInToday <= 0 && activeToday == null) return null;
    return computeEnergyBalance({ profile, schedule: schedulePrefs, caloriesIn: caloriesInToday, activeCalories: activeToday });
  }, [profile, schedulePrefs, caloriesInToday, wearableToday]);

  // Coach Notices: an occasional (roughly every 1-2 weeks), deterministically
  // detected pattern observation, queued the same way as the daily message.
  useEffect(() => {
    if (!loaded) return;
    getOrGenerateCoachNotice().then((notice) => {
      if (notice) addPendingCoachMessage(notice);
    }).catch(() => {});
  }, [loaded]);

  // Streak protection: evening nudge unless today's session is already logged.
  useEffect(() => {
    if (!loaded) return;
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const trainedToday = sessions.some((s) => new Date(s.started_at) >= todayStart);
    // From the second missed day the companion's own check-in takes over,
    // so nobody gets two evening nudges.
    const buddyCovers =
      useSettingsStore.getState().buddyReminders && (avatar.daysSinceWorkout ?? 0) >= 2;
    if (trainedToday || buddyCovers) {
      cancelStreakNudge();
    } else {
      ensureNotificationPermissions().then((ok) => {
        if (ok) scheduleStreakNudge(currentStreak);
      });
    }
  }, [loaded, sessions, currentStreak, avatar.daysSinceWorkout]);

  const now = new Date();
  const hour = now.getHours();
  const greeting = hour < 12 ? 'Morning' : hour < 17 ? 'Afternoon' : 'Evening';
  // The timing-screen date line: "SAT 13.12 · WK01 D03".
  const dateLine = [
    `${now.toLocaleDateString('en-GB', { weekday: 'short' }).toUpperCase()} ${String(now.getDate()).padStart(2, '0')}.${String(now.getMonth() + 1).padStart(2, '0')}`,
    todayWorkout ? `WK${String(todayWorkout.week_number).padStart(2, '0')} D${String(todayWorkout.day_number).padStart(2, '0')}` : null,
  ].filter(Boolean).join(' · ');
  const sessionStarts = useMemo(() => sessions.map((s) => s.started_at), [sessions]);

  const weekPlanned = workouts.length;

  // Upcoming workouts in plan order, starting after the current one and
  // wrapping around so every other day is reachable.
  const upcoming = workouts.length > 1
    ? Array.from({ length: workouts.length - 1 }, (_, i) =>
        workouts[(currentWorkoutIndex + 1 + i) % workouts.length])
    : [];

  return (
    <View style={{ flex: 1, backgroundColor: Colors.background }}>
    <SafeAreaView style={{ flex: 1 }}>
      <StatusBar barStyle="light-content" />
      <ScrollView
        contentContainerStyle={{ paddingBottom: 96 }}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={32}
        onScroll={(e) => {
          const past = e.nativeEvent.contentOffset.y > 260;
          if (past !== collapsed) setCollapsed(past);
        }}
      >
        {/* Header */}
        <View style={{ paddingHorizontal: 20, paddingTop: 20, paddingBottom: 4, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: Colors.textSecondary, fontFamily: Fonts.mono, fontSize: 12, letterSpacing: 1 }}>{dateLine}</Text>
            <Text style={{ color: Colors.text, fontFamily: Fonts.black, fontSize: 28, marginTop: 4 }} numberOfLines={2}>
              {firstNameOf(profile?.name) ? `${greeting}, ${firstNameOf(profile?.name)}` : `Good ${greeting.toLowerCase()}`}
            </Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            {/* Exercise Library — look up any movement without a workout running. */}
            <TouchableOpacity
              onPress={() => navigation.navigate('ExerciseLibrary')}
              accessibilityRole="button"
              accessibilityLabel="Exercise library"
              hitSlop={8}
              style={{
                width: 44,
                height: 44,
                borderRadius: 14,
                backgroundColor: Colors.surface,
                borderWidth: 1,
                borderColor: Colors.border,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name="search" size={20} color={Colors.text} />
            </TouchableOpacity>
          </View>
        </View>

        {/* The companion, beside recovery readiness when a wearable has
            synced. First on the page: it is the reason to come back, and the
            session card sits right under it. */}
        <TodayBento avatar={avatar} readiness={readiness} isPremium={isPremium} onOpenCompanion={() => setCompanionOpen(true)} />

        {/* Predictive injury risk (shows only when a joint has an elevated signal) */}
        <InjuryRiskCard signals={riskSignals} />

        {/* Energy balance — food in vs calories burned (shows once food is logged
            today, or as soon as the wearable reports active calories) */}
        {energyBalance && <EnergyBalanceCard balance={energyBalance} goalCategory={goals[0]?.category} />}

        {/* Today's session — the one ember block on the page. */}
        {todayWorkout ? (
          <View style={{
            marginHorizontal: 16,
            marginTop: 16,
            backgroundColor: Colors.primary,
            borderRadius: BorderRadius.xl,
            padding: 18,
          }}>
            {suggestion && (
              <TouchableOpacity
                onPress={() => navigation.navigate('ProgramDetail', { programId: suggestion.id })}
                accessibilityRole="button"
                style={{
                  minHeight: 44,
                  marginBottom: 14,
                  borderRadius: 14,
                  backgroundColor: Colors.background,
                  paddingHorizontal: 14,
                  paddingVertical: 10,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 10,
                }}
              >
                <Ionicons name={nudge === 'lighter' ? 'leaf-outline' : 'timer-outline'} size={18} color={Colors.iceSoft} />
                <View style={{ flex: 1 }}>
                  <Text style={{ color: Colors.textSecondary, fontFamily: Fonts.mono, fontSize: 11, letterSpacing: 0.5 }}>
                    {nudge === 'lighter' ? 'LIGHTER OPTION' : 'SHORT ONE'}
                  </Text>
                  <Text style={{ color: Colors.text, fontFamily: Fonts.bold, fontSize: 15 }} numberOfLines={1}>
                    {`${suggestion.name} · ${suggestion.durationMin} min`}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color={Colors.muted} />
              </TouchableOpacity>
            )}
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={{ color: Colors.onPrimary, fontFamily: Fonts.monoBold, fontSize: 12, letterSpacing: 1 }}>
                {`TODAY · ${todayWorkout.estimated_duration_min} MIN`}
              </Text>
              <Text style={{ color: Colors.onPrimary, fontFamily: Fonts.monoBold, fontSize: 12, letterSpacing: 1 }}>
                {`${todayWorkout.exercises.length} MOVES`}
              </Text>
            </View>
            <Text style={{ color: Colors.onPrimary, fontFamily: Fonts.black, fontSize: 28, lineHeight: 30, marginTop: 10 }}>
              {todayWorkout.name}
            </Text>
            <Text style={{ color: Colors.onPrimary, fontFamily: Fonts.medium, fontSize: 13, marginTop: 4, opacity: 0.8 }}>
              {todayWorkout.focus}
            </Text>

            {/* Exercise previews */}
            <View style={{ marginTop: 12, marginBottom: 14 }}>
              {todayWorkout.exercises.slice(0, 3).map((we) => (
                <TouchableOpacity
                  key={we.id}
                  onPress={() => navigation.navigate('ExerciseDetail', {
                    exerciseId: we.exercise.id,
                    workoutId: todayWorkout.id,
                    workoutExerciseId: we.id,
                  })}
                  accessibilityRole="button"
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 10,
                    minHeight: 44,
                    borderTopWidth: 1,
                    borderTopColor: Colors.onPrimary + '40',
                  }}
                >
                  <Text style={{ color: Colors.onPrimary, fontFamily: Fonts.medium, fontSize: 15, flex: 1 }} numberOfLines={1}>
                    {we.exercise.name}
                  </Text>
                  <Text style={{ color: Colors.onPrimary, fontFamily: Fonts.monoBold, fontSize: 13 }}>
                    {`${we.target_sets}×${we.target_reps}`}
                  </Text>
                </TouchableOpacity>
              ))}
              {todayWorkout.exercises.length > 3 && (
                <Text style={{ color: Colors.onPrimary, fontFamily: Fonts.mono, fontSize: 12, opacity: 0.8, paddingTop: 6, borderTopWidth: 1, borderTopColor: Colors.onPrimary + '40' }}>
                  {`+${todayWorkout.exercises.length - 3} MORE`}
                </Text>
              )}
            </View>

            <TouchableOpacity
              onPress={() => navigation.navigate('WorkoutSession', { workoutId: todayWorkout.id })}
              activeOpacity={0.85}
              accessibilityRole="button"
              style={{
                height: 54,
                borderRadius: 16,
                backgroundColor: Colors.background,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 10,
              }}
            >
              <Text style={{ color: Colors.text, fontFamily: Fonts.black, fontSize: 18 }}>Start session</Text>
              <Ionicons name="arrow-forward" size={18} color={Colors.flame} />
            </TouchableOpacity>
          </View>
        ) : (
          <View style={{
            marginHorizontal: 16,
            marginTop: 16,
            backgroundColor: Colors.surface,
            borderRadius: BorderRadius.xl,
            padding: 24,
            borderWidth: 1,
            borderColor: Colors.border,
            alignItems: 'center',
          }}>
            <Ionicons name="moon-outline" size={36} color={Colors.ice} style={{ marginBottom: 10 }} />
            <Text style={{ color: Colors.text, fontFamily: Fonts.black, fontSize: 20, textAlign: 'center' }}>Rest day</Text>
            <Text style={{ color: Colors.textSecondary, fontFamily: Fonts.regular, fontSize: 14, textAlign: 'center', marginTop: 6 }}>
              Take it easy — recovery is when you grow.
            </Text>
          </View>
        )}

        {/* This week */}
        <WeekStrip
          sessionStarts={sessionStarts}
          thisWeek={thisWeekSessions}
          planned={weekPlanned}
          longestStreak={longestStreak}
          totalSessions={totalSessions}
        />

        {/* Focused programs (Flexibility, Balance, Strength, ...) from
            Supabase. Renders nothing when none are active. */}
        <ProgramSections />

        {/* Regenerate workout */}
        <TouchableOpacity
          onPress={handleRegenerate}
          disabled={regenerating}
          activeOpacity={0.8}
          style={{
            marginHorizontal: 16,
            marginTop: 12,
            backgroundColor: Colors.surface,
            borderRadius: BorderRadius.lg,
            paddingVertical: 14,
            paddingHorizontal: 18,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 12,
            borderWidth: 1,
            borderColor: Colors.border,
          }}
        >
          <Ionicons name="refresh-outline" size={20} color={regenerating ? Colors.muted : Colors.primary} />
          <Text style={{ color: regenerating ? Colors.muted : Colors.text, fontFamily: Fonts.bold, fontSize: 14, flex: 1 }}>
            {regenerating ? 'Generating new plan…' : 'Regenerate today\'s workout'}
          </Text>
          {!regenerating && <Ionicons name="chevron-forward" size={16} color={Colors.muted} />}
        </TouchableOpacity>

        {/* Premium upsell card */}
        {!isPremium && (
          <TouchableOpacity
            style={{
              margin: 16,
              marginTop: 20,
              backgroundColor: Colors.primary + '11',
              borderRadius: BorderRadius.xl,
              padding: 18,
              borderWidth: 1,
              borderColor: Colors.primary + '44',
              flexDirection: 'row',
              alignItems: 'center',
              gap: 14,
            }}
            onPress={() => openPremium()}
          >
            <Ionicons name="scan-outline" size={28} color={Colors.primary} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: Colors.primary, fontFamily: Fonts.black, fontSize: 15 }}>
                {formCoachEnabled ? 'Unlock AI Form Coach' : 'Unlock RYZR Premium'}
              </Text>
              <Text style={{ color: Colors.textSecondary, fontFamily: Fonts.regular, fontSize: 12, marginTop: 2 }}>
                {formCoachEnabled
                  ? 'Real-time camera analysis — upgrade to Premium'
                  : 'AI plans, coach chat and advanced charts'}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={Colors.primary} />
          </TouchableOpacity>
        )}

        {/* Upcoming workouts */}
        {upcoming.length > 0 && (
          <View style={{ paddingHorizontal: 16, marginTop: 20 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
              <Text style={{ color: Colors.text, fontFamily: Fonts.black, fontSize: 20 }}>Coming up</Text>
              <Text style={{ color: Colors.textSecondary, fontFamily: Fonts.mono, fontSize: 11, letterSpacing: 0.5 }}>TAP TO SWITCH</Text>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16, paddingHorizontal: 16 }}>
              {upcoming.map((w) => (
                <TouchableOpacity
                  key={w.id}
                  activeOpacity={0.8}
                  onPress={() => selectWorkout(w.id)}
                  style={{
                    width: 160,
                    backgroundColor: Colors.surface,
                    borderRadius: BorderRadius.lg + 2,
                    padding: 14,
                    marginRight: 10,
                    borderWidth: 1,
                    borderColor: Colors.border,
                  }}
                >
                  <Text style={{ color: Colors.textSecondary, fontFamily: Fonts.mono, fontSize: 11 }}>
                    {`WK${String(w.week_number).padStart(2, '0')} D${String(w.day_number).padStart(2, '0')}`}
                  </Text>
                  <Text style={{ color: Colors.text, fontFamily: Fonts.bold, fontSize: 15, marginTop: 6 }} numberOfLines={2}>{w.name}</Text>
                  <Text style={{ color: Colors.textSecondary, fontFamily: Fonts.mono, fontSize: 12, marginTop: 6 }}>{`${w.estimated_duration_min} MIN`}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>

    {/* Floating coach button */}
    <TouchableOpacity
      style={styles.coachFab}
      onPress={() => isPremium ? setChatOpen(true) : openPremium('AI Coach Chat')}
      activeOpacity={0.85}
    >
      {!isPremium && <Ionicons name="lock-closed" size={14} color={Colors.iceSoft} />}
      <Ionicons name="chatbubble-ellipses-outline" size={20} color={Colors.iceSoft} />
      <Text style={styles.coachFabLabel}>Coach</Text>
      {pendingCoachMessages.length > 0 && (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{pendingCoachMessages.length}</Text>
        </View>
      )}
    </TouchableOpacity>

    {/* The companion, shrunk to a badge once the card has scrolled away. */}
    {collapsed && (
      <SafeAreaView edges={['top']} style={{ position: 'absolute', top: 0, right: 16 }} pointerEvents="box-none">
        <TouchableOpacity
          onPress={() => setCompanionOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={`${avatar.name}. ${avatar.moodLine}`}
          style={styles.companionBadge}
        >
          <CompanionArt
            character={avatar.character.id}
            stage={avatar.stage}
            mood={avatar.mood}
            glow={avatar.glow}
            size={36}
            radius={18}
            animate={false}
            gear={avatar.milestones.earned.map((m) => m.id)}
          />
          {avatar.moodInfo.streak > 0 && (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, paddingRight: 6 }}>
              <Ionicons name="flame" size={13} color={Colors.primary} />
              <Text style={{ color: Colors.text, fontFamily: Fonts.monoBold, fontSize: 12 }}>{avatar.moodInfo.streak}</Text>
            </View>
          )}
        </TouchableOpacity>
      </SafeAreaView>
    )}

    <CoachChatSheet visible={chatOpen} onClose={() => setChatOpen(false)} />
    <CompanionSheet visible={companionOpen} onClose={() => setCompanionOpen(false)} avatar={avatar} />
    <CompanionIntro visible={showIntro} avatar={avatar} onDone={() => {}} />
    </View>
  );
}

const styles = StyleSheet.create({
  companionBadge: {
    marginTop: 8,
    minHeight: 44,
    padding: 4,
    borderRadius: 24,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    shadowColor: Colors.background,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.6,
    shadowRadius: 10,
    elevation: 8,
  },
  coachFab: {
    position: 'absolute',
    bottom: 28,
    right: 24,
    height: 50,
    paddingHorizontal: 18,
    borderRadius: 25,
    // Ice, not ember: the coach is information, and the only ember block
    // on Today should be the session to start.
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.ice,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    shadowColor: Colors.background,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.6,
    shadowRadius: 10,
    elevation: 8,
  },
  coachFabLabel: {
    color: Colors.iceSoft,
    fontFamily: Fonts.bold,
    fontSize: 15,
  },
  badge: {
    position: 'absolute',
    top: -6,
    right: -6,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    borderWidth: 2,
    borderColor: Colors.background,
  },
  badgeText: {
    color: Colors.onPrimary,
    fontSize: 11,
    fontFamily: Fonts.black,
  },
});
