import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StatusBar } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useIsFocused, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { MainTabParamList, TodayStackParamList } from '../../types';
import { firstNameOf, useProfileStore } from '../../store/profileStore';
import { useWorkoutStore } from '../../store/workoutStore';
import { useHistoryStore } from '../../store/historyStore';
import { useAuthStore } from '../../store/authStore';
import { useAvatar, useAvatarStore } from '../../store/avatarStore';
import { useWearablesStore } from '../../store/wearablesStore';
import { Health } from '../../lib/health';
import { AvatarCard } from '../../components/avatar/AvatarCard';
import { CompanionIntro } from '../../components/avatar/CompanionIntro';
import { CompanionSheet } from '../../components/avatar/CompanionSheet';
import { FeaturedGearPopup } from '../../components/store/FeaturedGearPopup';
import { localDayKey } from '../../lib/nutrition';
import { Colors, Fonts, Gradients, BorderRadius, Spacing } from '../../constants/theme';

// The launch screen: the companion, then one large, legible tile per destination.
//
// Why this exists: the bottom tab bar is the primary navigation and stays
// exactly as it was, but its 28px icons are easy to overlook on first run.
// This screen names every destination in full, at a size that reads at arm's
// length, and deliberately reuses the SAME Ionicons as MainTabNavigator's
// TAB_ICONS — so a tap here teaches which small icon to reach for next time.
// Keep the two icon sets in sync; that pairing is the whole point.
//
// It is the initial route of TodayNavigator rather than a sixth tab, so the
// tab bar stays at five and the hub costs no horizontal room.

// Holds the companion's space while history loads, so the tiles below don't
// jump when it arrives. Roughly the card's height without a banner.
const COMPANION_PLACEHOLDER_HEIGHT = 226;

type GridItem = {
  tab: keyof MainTabParamList;
  label: string;
  sub: string;
  icon: keyof typeof Ionicons.glyphMap;
};

// Icons mirror MainTabNavigator TAB_ICONS (active variants).
const GRID: GridItem[] = [
  { tab: 'Nutrition', label: 'Nutrition', sub: 'Log meals & calories', icon: 'restaurant' },
  { tab: 'Progress', label: 'Progress', sub: 'Charts, PRs & streaks', icon: 'bar-chart' },
  { tab: 'Store', label: 'Store', sub: 'Premium & gear', icon: 'bag' },
  { tab: 'Profile', label: 'Profile', sub: 'Plan & settings', icon: 'person' },
];

export function HomeScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<TodayStackParamList>>();
  const { profile } = useProfileStore();
  const todayWorkout = useWorkoutStore((s) => s.todayWorkout);
  const userId = useAuthStore((s) => s.session?.user?.id);
  const { loaded, failed, loading, fetchHistory } = useHistoryStore();
  // This screen stays mounted under the rest of the Today stack.
  const isFocused = useIsFocused();

  // TodayScreen used to be the landing screen and primed history on mount.
  // Home sits in front of it now, and the companion needs history to draw. If
  // a fetch failed, coming back to this screen tries again.
  useEffect(() => {
    if (userId && isFocused && !loaded) fetchHistory(userId);
  }, [userId, loaded, isFocused]);

  // The companion's mood reads last night's sleep and recovery, so health data
  // has to load here too, not only when TodayScreen opens.
  const wearableConnected = useWearablesStore((s) => s.connected.length > 0);
  useEffect(() => {
    if (!userId) return;
    const wearables = useWearablesStore.getState();
    wearables.loadHistory(userId).catch(() => {});
    if (wearableConnected && Health.isAvailable()) wearables.sync(userId);
  }, [userId, wearableConnected]);

  const avatar = useAvatar();
  const [companionOpen, setCompanionOpen] = useState(false);
  const introSeenAt = useAvatarStore((s) => s.introSeenAt);
  // Until history is in, everyone looks like an unhatched egg. Drawing the card
  // then would flash the wrong creature and celebrate a stage-up every launch.
  const companionReady = loaded && useAvatarStore.persist.hasHydrated();
  // The pop-up waits until this screen is the one being looked at.
  const showIntro = isFocused && companionReady && !introSeenAt;
  // Never on the day someone meets their companion, and never over its sheet:
  // iOS drops a second modal that opens on top of another.
  const canShowGear =
    isFocused && companionReady && !companionOpen &&
    !!introSeenAt && localDayKey(new Date(introSeenAt)) !== localDayKey();

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const firstName = firstNameOf(profile?.name);

  const openTab = (tab: keyof MainTabParamList) => {
    navigation.getParent<BottomTabNavigationProp<MainTabParamList>>()?.navigate(tab);
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: Colors.background }} edges={['top']}>
      <StatusBar barStyle="light-content" />
      <ScrollView
        contentContainerStyle={{ padding: Spacing.lg, paddingBottom: Spacing.xl }}
        showsVerticalScrollIndicator={false}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: Colors.textSecondary, fontSize: 14, fontWeight: '600' }}>{greeting}</Text>
            <Text style={{ color: Colors.text, fontSize: 30, fontWeight: '900', marginTop: 2 }}>
              {firstName || 'Welcome back'}
            </Text>
          </View>
        </View>

        {companionReady ? (
          <AvatarCard
            avatar={avatar}
            active={isFocused}
            onPress={() => setCompanionOpen(true)}
            style={{ marginHorizontal: 0, marginTop: Spacing.lg }}
          />
        ) : (
          <TouchableOpacity
            activeOpacity={0.85}
            disabled={!failed || loading}
            onPress={() => userId && fetchHistory(userId)}
            accessibilityRole={failed ? 'button' : undefined}
            style={{
              alignItems: 'center',
              justifyContent: 'center',
              padding: Spacing.lg,
              height: COMPANION_PLACEHOLDER_HEIGHT,
              marginTop: Spacing.lg,
              backgroundColor: Colors.surface,
              borderWidth: 1,
              borderColor: Colors.border,
              borderRadius: BorderRadius.xl,
            }}
          >
            {failed && (
              <>
                <Text style={{ color: Colors.text, fontFamily: Fonts.bold, fontSize: 16, textAlign: 'center' }}>
                  {`${avatar.name} can't load right now`}
                </Text>
                <Text style={{ color: Colors.textSecondary, fontFamily: Fonts.regular, fontSize: 14, textAlign: 'center', marginTop: 4 }}>
                  {loading ? 'Trying again…' : 'Your progress is safe. Check your connection and tap to try again.'}
                </Text>
              </>
            )}
          </TouchableOpacity>
        )}

        <TouchableOpacity
          activeOpacity={0.85}
          onPress={() => navigation.navigate('TodayHome')}
          style={{ marginTop: Spacing.md, borderRadius: BorderRadius.xl, overflow: 'hidden' }}
          accessibilityRole="button"
          accessibilityLabel="Daily workout"
        >
          <LinearGradient
            colors={Gradients.ember}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{ padding: Spacing.lg, minHeight: 150, justifyContent: 'space-between' }}
          >
            <View
              style={{
                width: 56,
                height: 56,
                borderRadius: BorderRadius.lg,
                backgroundColor: 'rgba(0,0,0,0.22)',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name="flash" size={32} color={Colors.text} />
            </View>
            <View style={{ marginTop: Spacing.md }}>
              <Text style={{ color: Colors.text, fontSize: 26, fontWeight: '900' }}>Daily Workout</Text>
              <Text style={{ color: 'rgba(255,255,255,0.88)', fontSize: 15, fontWeight: '600', marginTop: 3 }}>
                {todayWorkout?.name ?? "Start today's session"}
              </Text>
            </View>
          </LinearGradient>
        </TouchableOpacity>

        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            marginTop: Spacing.md,
            rowGap: Spacing.md,
          }}
        >
          {GRID.map((item) => (
            <TouchableOpacity
              key={item.tab}
              activeOpacity={0.85}
              onPress={() => openTab(item.tab)}
              accessibilityRole="button"
              accessibilityLabel={item.label}
              style={{
                width: '48.5%',
                minHeight: 132,
                backgroundColor: Colors.surface,
                borderWidth: 1,
                borderColor: Colors.border,
                borderRadius: BorderRadius.lg,
                padding: Spacing.md,
                justifyContent: 'space-between',
              }}
            >
              <View
                style={{
                  width: 46,
                  height: 46,
                  borderRadius: BorderRadius.md,
                  backgroundColor: Colors.surface2,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons name={item.icon} size={26} color={Colors.primary} />
              </View>
              <View style={{ marginTop: Spacing.sm }}>
                <Text style={{ color: Colors.text, fontSize: 17, fontWeight: '800' }}>{item.label}</Text>
                <Text style={{ color: Colors.muted, fontSize: 12, fontWeight: '600', marginTop: 2 }}>
                  {item.sub}
                </Text>
              </View>
            </TouchableOpacity>
          ))}
        </View>

        {/* Sits below the grid rather than in it: the four above are tabs, this
            is a screen inside the Today stack, and the shape says so. */}
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={() => navigation.navigate('ExerciseLibrary')}
          accessibilityRole="button"
          accessibilityLabel="Exercise library"
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: Spacing.md,
            marginTop: Spacing.md,
            backgroundColor: Colors.surface,
            borderWidth: 1,
            borderColor: Colors.border,
            borderRadius: BorderRadius.lg,
            padding: Spacing.md,
          }}
        >
          <View
            style={{
              width: 46,
              height: 46,
              borderRadius: BorderRadius.md,
              backgroundColor: Colors.surface2,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="search" size={26} color={Colors.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: Colors.text, fontSize: 17, fontWeight: '800' }}>Exercise Library</Text>
            <Text style={{ color: Colors.muted, fontSize: 12, fontWeight: '600', marginTop: 2 }}>
              Look up any exercise & watch the demo
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={Colors.muted} />
        </TouchableOpacity>
      </ScrollView>
      <CompanionSheet visible={companionOpen} onClose={() => setCompanionOpen(false)} avatar={avatar} />
      <CompanionIntro visible={showIntro} avatar={avatar} onDone={() => {}} />
      <FeaturedGearPopup enabled={canShowGear} />
    </SafeAreaView>
  );
}
