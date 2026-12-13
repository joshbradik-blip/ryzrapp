import { trackEvent } from '../../lib/funnel';
import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Switch,
  Alert,
  Modal,
  Platform,
  TextInput,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { ACTIVITIES } from '../../constants/activities';
import { BorderRadius, Colors, Fonts } from '../../constants/theme';
import { ProfileHero } from '../../components/avatar/ProfileHero';
import { CompanionPicker } from '../../components/avatar/CompanionPicker';
import { useAvatar } from '../../store/avatarStore';
import { useAuthStore } from '../../store/authStore';
import { cleanName, useProfileStore } from '../../store/profileStore';
import { useSubscriptionStore } from '../../store/subscriptionStore';
import { useWorkoutStore } from '../../store/workoutStore';
import { useHistoryStore } from '../../store/historyStore';
import { useWearablesStore } from '../../store/wearablesStore';
import { useSettingsStore } from '../../store/settingsStore';
import { useReviewStore } from '../../store/reviewStore';
import { openStoreListing, emailFeedback } from '../../lib/review';
import { askNotificationPermission } from '../../lib/notifications';
import { usePremiumPrompt } from '../../lib/usePremiumPrompt';
import { PromoCodeRow } from '../../components/ui/PromoCodeRow';
import { VoicePickerSheet } from '../../components/settings/VoicePickerSheet';
import { trainerVoiceName } from '../../constants/voices';
import { generateWorkoutPlan } from '../../lib/anthropic';
import { kgToDisplay, displayToKg, weightLabel } from '../../lib/units';
import { InjurySeverity, GoalCategory, ProfileStackParamList } from '../../types';

const BODY_PARTS = ['lower_back','knees','left_shoulder','right_shoulder','wrists','elbows','neck','hips','ankles'];
const PART_LABELS: Record<string, string> = {
  lower_back: 'Lower Back', knees: 'Knees', left_shoulder: 'Left Shoulder',
  right_shoulder: 'Right Shoulder', wrists: 'Wrists', elbows: 'Elbows',
  neck: 'Neck', hips: 'Hips', ankles: 'Ankles',
};
const SEVERITIES: { value: InjurySeverity; label: string }[] = [
  { value: 'cautious', label: 'Cautious' },
  { value: 'active_pain', label: 'Active pain' },
  { value: 'avoid', label: 'Avoid' },
];
const GOAL_OPTIONS = [
  { value: 'build_muscle', label: 'Get stronger & build muscle' },
  { value: 'lose_fat', label: 'Lose fat & get leaner' },
  { value: 'specific_activity', label: 'Improve at a specific activity' },
  { value: 'rehab', label: 'Rehab / return from injury' },
  { value: 'general_fitness', label: 'General fitness & feel better' },
];

const EQUIPMENT_OPTIONS: { id: string; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { id: 'dumbbell',         label: 'Dumbbells',         icon: 'barbell-outline' },
  { id: 'barbell',          label: 'Barbell + Plates',  icon: 'barbell-outline' },
  { id: 'kettlebell',       label: 'Kettlebells',        icon: 'ellipse-outline' },
  { id: 'resistance_band',  label: 'Resistance Bands',  icon: 'git-branch-outline' },
  { id: 'pull_up_bar',      label: 'Pull-Up Bar',        icon: 'trending-up-outline' },
  { id: 'bench',            label: 'Bench',              icon: 'reorder-two-outline' },
  { id: 'cable_machine',    label: 'Cable Machine',      icon: 'settings-outline' },
  { id: 'cardio_treadmill', label: 'Treadmill',          icon: 'walk-outline' },
  { id: 'cardio_bike',      label: 'Exercise Bike',      icon: 'bicycle-outline' },
  { id: 'cardio_rower',     label: 'Rowing Machine',     icon: 'boat-outline' },
  { id: 'box',              label: 'Plyo Box',           icon: 'cube-outline' },
  { id: 'jump_rope',        label: 'Jump Rope',          icon: 'git-commit-outline' },
];

function SettingRow({
  icon, label, value, onPress, rightElement,
}: {
  icon: keyof typeof Ionicons.glyphMap; label: string; value?: string; onPress?: () => void; rightElement?: React.ReactNode;
}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={value ? `${label}, ${value}` : label}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 16,
        paddingHorizontal: 16,
        minHeight: 56,
        gap: 14,
        borderBottomWidth: 1,
        borderBottomColor: Colors.border,
      }}
    >
      <Ionicons name={icon} size={22} color={Colors.textSecondary} style={{ width: 26 }} />
      <Text style={{ color: Colors.text, fontSize: 17, flex: 1, fontFamily: Fonts.medium }}>{label}</Text>
      {value && <Text style={{ color: Colors.textSecondary, fontSize: 13, fontFamily: Fonts.mono, flexShrink: 1, textAlign: 'right' }}>{value.toUpperCase()}</Text>}
      {rightElement}
      {onPress && <Ionicons name="chevron-forward" size={16} color={Colors.muted} />}
    </TouchableOpacity>
  );
}

function SectionHeader({ title }: { title: string }) {
  return (
    <Text style={{ color: Colors.textSecondary, fontSize: 11, fontFamily: Fonts.monoBold, letterSpacing: 1, paddingHorizontal: 20, paddingTop: 24, paddingBottom: 8 }}>
      {title}
    </Text>
  );
}

export function ProfileScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<ProfileStackParamList>>();
  const { signOut, deleteAccount, session } = useAuthStore();
  const { profile, injuries, disabilities, schedulePrefs, goals, equipment, setEquipment, setDisabilities, setProfile } = useProfileStore();
  const { isPremium } = useSubscriptionStore();
  const { setWorkouts, setTodayWorkout } = useWorkoutStore();
  const { totalSessions, currentStreak, bestWeights, fetchHistory } = useHistoryStore();
  const avatar = useAvatar();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [nameOpen, setNameOpen] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const buddyReminders = useSettingsStore((s) => s.buddyReminders);
  const setBuddyReminders = useSettingsStore((s) => s.setBuddyReminders);
  const connectedWearables = useWearablesStore((s) => s.connected);

  const promptPremium = usePremiumPrompt();
  const [voicePickerOpen, setVoicePickerOpen] = useState(false);

  const userId = session?.user?.id;
  useEffect(() => {
    if (userId) fetchHistory(userId);
  }, [userId]);

  const recentPRs = Object.values(bestWeights).filter(
    (b) => Date.now() - new Date(b.at).getTime() < 30 * 86400000
  ).length;

  const { voiceEnabled, hapticsEnabled, trainerVoiceId, futureSelfConsent, setVoiceEnabled, setHapticsEnabled, setFutureSelfConsent } = useSettingsStore();
  const units: 'imperial' | 'metric' = profile?.weight_unit === 'lbs' ? 'imperial' : 'metric';
  const setUnits = (u: 'imperial' | 'metric') =>
    setProfile({ weight_unit: u === 'imperial' ? 'lbs' : 'kg' });
  const [regenerating, setRegenerating] = useState(false);

  // Equipment modal state
  const [equipmentModalVisible, setEquipmentModalVisible] = useState(false);
  const [draftEquipment, setDraftEquipment] = useState<string[]>([]);
  const [bodyweightOnly, setBodyweightOnly] = useState(false);

  // Disabilities modal state
  const [disabilityModalVisible, setDisabilityModalVisible] = useState(false);
  const [draftDisabilities, setDraftDisabilities] = useState<string[]>([]);

  // Body stats modal state
  const [statsModalVisible, setStatsModalVisible] = useState(false);
  const [draftWeight, setDraftWeight] = useState('');
  const [draftWeightUnit, setDraftWeightUnit] = useState<'kg' | 'lbs'>('kg');
  const [draftHeightCm, setDraftHeightCm] = useState('');
  const [draftHeightFt, setDraftHeightFt] = useState('');
  const [draftHeightIn, setDraftHeightIn] = useState('');
  const [draftHeightUnit, setDraftHeightUnit] = useState<'cm' | 'ft'>('cm');

  // Injuries modal state
  const [injuriesModalVisible, setInjuriesModalVisible] = useState(false);
  const [draftInjuries, setDraftInjuries] = useState<typeof injuries>([]);

  // Goals modal state
  const [goalsModalVisible, setGoalsModalVisible] = useState(false);
  const [draftGoalCategory, setDraftGoalCategory] = useState('');
  const [draftActivity, setDraftActivity] = useState('');
  const [draftCustomActivity, setDraftCustomActivity] = useState('');

  const openStatsModal = () => {
    const unit = profile?.weight_unit ?? 'kg';
    setDraftWeightUnit(unit);
    setDraftWeight(String(kgToDisplay(profile?.weight_kg ?? 0, unit)));
    const cm = profile?.height_cm ?? 0;
    setDraftHeightCm(String(cm));
    const totalIn = cm / 2.54;
    setDraftHeightFt(String(Math.floor(totalIn / 12)));
    setDraftHeightIn(String(Math.round(totalIn % 12)));
    setDraftHeightUnit('cm');
    setStatsModalVisible(true);
  };

  const toggleDraftWeightUnit = (u: 'kg' | 'lbs') => {
    if (u === draftWeightUnit) return;
    const val = parseFloat(draftWeight);
    if (!isNaN(val)) setDraftWeight((u === 'lbs' ? val * 2.20462 : val * 0.453592).toFixed(1));
    setDraftWeightUnit(u);
  };

  const toggleDraftHeightUnit = (u: 'cm' | 'ft') => {
    if (u === draftHeightUnit) return;
    if (u === 'ft') {
      const cm = parseFloat(draftHeightCm);
      if (!isNaN(cm)) {
        const totalIn = cm / 2.54;
        setDraftHeightFt(String(Math.floor(totalIn / 12)));
        setDraftHeightIn(String(Math.round(totalIn % 12)));
      }
    } else {
      const ft = parseFloat(draftHeightFt) || 0;
      const inches = parseFloat(draftHeightIn) || 0;
      setDraftHeightCm(((ft * 12 + inches) * 2.54).toFixed(1));
    }
    setDraftHeightUnit(u);
  };

  const saveStats = () => {
    const rawWeight = parseFloat(draftWeight);
    const weightKg = draftWeightUnit === 'lbs' ? rawWeight * 0.453592 : rawWeight;
    const heightCm = draftHeightUnit === 'ft'
      ? ((parseFloat(draftHeightFt) || 0) * 12 + (parseFloat(draftHeightIn) || 0)) * 2.54
      : parseFloat(draftHeightCm);
    if (profile) {
      useProfileStore.getState().setProfile({ ...profile, weight_kg: parseFloat(weightKg.toFixed(1)), height_cm: parseFloat(heightCm.toFixed(1)), weight_unit: draftWeightUnit });
    }
    setStatsModalVisible(false);
  };

  const openInjuriesModal = () => {
    setDraftInjuries([...injuries]);
    setInjuriesModalVisible(true);
  };

  const toggleInjuryPart = (part: string) => {
    setDraftInjuries((prev) => {
      const existing = prev.find((i) => i.body_part === part);
      if (existing) return prev.filter((i) => i.body_part !== part);
      return [...prev, { id: Math.random().toString(36).slice(2), body_part: part, severity: 'cautious' as InjurySeverity }];
    });
  };

  const setInjurySeverity = (part: string, severity: InjurySeverity) => {
    setDraftInjuries((prev) => prev.map((i) => i.body_part === part ? { ...i, severity } : i));
  };

  const saveInjuries = () => {
    useProfileStore.getState().setInjuries(draftInjuries);
    setInjuriesModalVisible(false);
  };

  const openGoalsModal = () => {
    setDraftGoalCategory(goals[0]?.category ?? 'general_fitness');
    const activity = goals[0]?.specific_activity ?? '';
    setDraftActivity(ACTIVITIES.includes(activity) ? activity : '');
    setDraftCustomActivity(ACTIVITIES.includes(activity) ? '' : activity);
    setGoalsModalVisible(true);
  };

  const saveGoals = () => {
    const activity = (draftActivity || draftCustomActivity).trim();
    if (draftGoalCategory === 'specific_activity' && !activity) {
      Alert.alert('Choose an activity', 'Select an activity or type your own before saving.');
      return;
    }
    const existing = goals[0];
    useProfileStore.getState().setGoals([{
      id: existing?.id ?? Math.random().toString(36).slice(2),
      category: draftGoalCategory as GoalCategory,
      specific_activity: draftGoalCategory === 'specific_activity' ? activity : undefined,
      target_weeks: existing?.target_weeks ?? 4,
    }]);
    setGoalsModalVisible(false);
  };

  const openEquipmentModal = () => {
    setDraftEquipment([...equipment]);
    setBodyweightOnly(equipment.length === 0);
    setEquipmentModalVisible(true);
  };

  const toggleEquipment = (id: string) => {
    setBodyweightOnly(false);
    setDraftEquipment((prev) =>
      prev.includes(id) ? prev.filter((e) => e !== id) : [...prev, id]
    );
  };

  const openDisabilityModal = () => {
    setDraftDisabilities([...disabilities]);
    setDisabilityModalVisible(true);
  };

  const toggleDisability = (id: string) => {
    setDraftDisabilities((prev) =>
      prev.includes(id) ? prev.filter((d) => d !== id) : [...prev, id]
    );
  };

  const saveDisabilities = () => {
    setDisabilities(draftDisabilities);
    setDisabilityModalVisible(false);
  };

  const saveEquipment = () => {
    setEquipment(bodyweightOnly ? [] : draftEquipment);
    setEquipmentModalVisible(false);
  };

  const handleRegenerate = async () => {
    if (!profile || !schedulePrefs) {
      Alert.alert('Complete your profile first');
      return;
    }
    if (!isPremium) {
      promptPremium('Unlimited Plan Regeneration');
      return;
    }
    Alert.alert('Regenerate Plan?', 'This will build you a fresh AI-powered workout plan based on your current profile.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Regenerate',
        onPress: async () => {
          setRegenerating(true);
          try {
            const workouts = await generateWorkoutPlan({
              profile, injuries, disabilities, schedule: schedulePrefs, goals, equipment,
              readiness: useWearablesStore.getState().readiness,
            });
            setWorkouts(workouts);
            if (workouts.length > 0) setTodayWorkout(workouts[0]);
            trackEvent('ai_plan_regenerated');
            Alert.alert('Plan updated!', 'Your new workout plan is ready.');
          } catch {
            Alert.alert('Error', 'Could not generate a new plan. Try again later.');
          } finally {
            setRegenerating(false);
          }
        },
      },
    ]);
  };

  // An explicit tap goes straight to the listing: the native prompt is
  // rate-limited by the OS and may show nothing at all, which reads as a
  // broken button. Opting out stops the automatic sheet nagging them later.
  const handleRate = () => {
    useReviewStore.getState().optOut();
    openStoreListing();
  };

  const handleSignOut = () => {
    Alert.alert('Sign out?', '', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: signOut },
    ]);
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: Colors.background }}>
      <CompanionPicker visible={pickerOpen} onClose={() => setPickerOpen(false)} avatar={avatar} />
      <Modal visible={nameOpen} transparent animationType="fade" onRequestClose={() => setNameOpen(false)}>
        <View style={{ flex: 1, backgroundColor: '#000000CC', justifyContent: 'center', padding: 20 }}>
          <View style={{ backgroundColor: Colors.surface, borderRadius: BorderRadius.xl, padding: 20, borderWidth: 1, borderColor: Colors.border }}>
            <Text style={{ color: Colors.text, fontFamily: Fonts.black, fontSize: 24 }}>Your name</Text>
            <Text style={{ color: Colors.textSecondary, fontFamily: Fonts.regular, fontSize: 16, lineHeight: 22, marginTop: 6 }}>
              This is what RYZR and your coach call you.
            </Text>
            <TextInput
              value={nameDraft}
              onChangeText={setNameDraft}
              placeholder="First name"
              placeholderTextColor={Colors.muted}
              autoFocus
              autoCapitalize="words"
              autoComplete="name-given"
              textContentType="givenName"
              autoCorrect={false}
              returnKeyType="done"
              accessibilityLabel="Your name"
              style={{
                marginTop: 16,
                minHeight: 56,
                borderRadius: BorderRadius.lg,
                borderWidth: 1,
                borderColor: Colors.border,
                backgroundColor: Colors.surface2,
                color: Colors.text,
                fontFamily: Fonts.medium,
                fontSize: 20,
                paddingHorizontal: 14,
              }}
            />
            {nameDraft.includes('@') && (
              <Text style={{ color: Colors.danger, fontFamily: Fonts.medium, fontSize: 16, marginTop: 8 }}>
                That looks like an email address. Please type your name.
              </Text>
            )}
            <View style={{ flexDirection: 'row', gap: 12, marginTop: 20 }}>
              <TouchableOpacity
                onPress={() => setNameOpen(false)}
                accessibilityRole="button"
                style={{ flex: 1, minHeight: 52, borderRadius: BorderRadius.lg, borderWidth: 1, borderColor: Colors.border, alignItems: 'center', justifyContent: 'center' }}
              >
                <Text style={{ color: Colors.text, fontFamily: Fonts.bold, fontSize: 17 }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => {
                  if (nameDraft.includes('@')) return;
                  setProfile({ name: nameDraft });
                  setNameOpen(false);
                }}
                accessibilityRole="button"
                style={{ flex: 1, minHeight: 52, borderRadius: BorderRadius.lg, backgroundColor: Colors.primary, alignItems: 'center', justifyContent: 'center' }}
              >
                <Text style={{ color: Colors.onPrimary, fontFamily: Fonts.black, fontSize: 17 }}>Save</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
      <ScrollView contentContainerStyle={{ paddingBottom: 60 }} showsVerticalScrollIndicator={false}>
        <ProfileHero
          avatar={avatar}
          name={cleanName(profile?.name) ?? 'Add your name'}
          isPremium={isPremium}
          onSwitch={() => setPickerOpen(true)}
        />

        {/* Stats */}
        <View style={{ flexDirection: 'row', gap: 8, marginHorizontal: 16, marginTop: 12 }}>
          {[{ value: String(totalSessions), label: 'SESSIONS' }, { value: String(currentStreak), label: 'STREAK' }, { value: String(recentPRs), label: 'PRS' }].map((st) => (
            <View
              key={st.label}
              style={{ flex: 1, backgroundColor: Colors.surface, borderRadius: BorderRadius.lg + 2, borderWidth: 1, borderColor: Colors.border, padding: 12 }}
            >
              <Text style={{ color: Colors.text, fontFamily: Fonts.black, fontSize: 30, lineHeight: 34 }}>{st.value}</Text>
              <Text style={{ color: Colors.textSecondary, fontFamily: Fonts.mono, fontSize: 11 }}>{st.label}</Text>
            </View>
          ))}
        </View>

        {/* Regenerate plan — ember for Premium (it is the action), plain and
            locked for free users. */}
        <View style={{ marginHorizontal: 16, marginTop: 12 }}>
          <TouchableOpacity
            onPress={handleRegenerate}
            disabled={regenerating}
            activeOpacity={0.85}
            accessibilityRole="button"
            style={{
              backgroundColor: isPremium ? Colors.primary : Colors.surface,
              borderRadius: BorderRadius.lg + 2,
              minHeight: 60,
              paddingHorizontal: 18,
              paddingVertical: 12,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 14,
              borderWidth: isPremium ? 0 : 1,
              borderColor: Colors.border,
            }}
          >
            <View style={{ flex: 1 }}>
              <Text style={{ color: isPremium ? Colors.onPrimary : Colors.text, fontFamily: Fonts.black, fontSize: 17 }}>
                {regenerating ? 'Regenerating…' : 'Regenerate my plan'}
              </Text>
              <Text style={{ color: isPremium ? Colors.onPrimary : Colors.textSecondary, fontFamily: Fonts.regular, fontSize: 13, marginTop: 2, opacity: isPremium ? 0.8 : 1 }}>
                {isPremium ? 'A fresh AI plan from your current data' : 'Premium feature'}
              </Text>
            </View>
            {isPremium
              ? <Ionicons name="refresh" size={20} color={Colors.onPrimary} />
              : <Text style={{ color: Colors.primary, fontFamily: Fonts.bold, fontSize: 14 }}>Upgrade</Text>}
          </TouchableOpacity>
        </View>

        {/* Refer a friend */}
        <View style={{ marginHorizontal: 16, marginTop: 12 }}>
          <TouchableOpacity
            onPress={() => navigation.navigate('Referral')}
            accessibilityRole="button"
            style={{
              backgroundColor: Colors.surface,
              borderRadius: BorderRadius.lg + 2,
              minHeight: 56,
              paddingHorizontal: 16,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 12,
              borderWidth: 1,
              borderColor: Colors.border,
            }}
          >
            <Ionicons name="gift-outline" size={20} color={Colors.ice} />
            <Text style={{ color: Colors.text, fontFamily: Fonts.medium, fontSize: 15, flex: 1 }}>Refer a friend</Text>
            <Text style={{ color: Colors.ice, fontFamily: Fonts.monoBold, fontSize: 12 }}>+1 MONTH</Text>
            <Ionicons name="chevron-forward" size={16} color={Colors.muted} />
          </TouchableOpacity>
        </View>

        {/* The buddy: everything about it in one place, in plain words. */}
        <SectionHeader title="YOUR BUDDY" />
        <View style={{ backgroundColor: Colors.surface, marginHorizontal: 16, borderRadius: BorderRadius.lg + 2, overflow: 'hidden', borderWidth: 1, borderColor: Colors.border }}>
          <SettingRow icon="paw-outline" label="Choose your buddy" value={avatar.character.name} onPress={() => setPickerOpen(true)} />
          <SettingRow
            icon="phone-portrait-outline"
            label={`Add ${avatar.character.name} to home screen`}
            onPress={() => navigation.navigate('BuddySetup', { from: 'profile' })}
          />
          <SettingRow
            icon="notifications-outline"
            label="Reminders from your buddy"
            rightElement={
              <Switch
                value={buddyReminders}
                onValueChange={async (on) => {
                  setBuddyReminders(on);
                  if (on && !(await askNotificationPermission())) {
                    Alert.alert(
                      'Notifications are off',
                      "To get reminders, turn on notifications for RYZR in your phone's Settings app.",
                    );
                  }
                }}
                trackColor={{ true: Colors.primary, false: Colors.surface3 }}
                thumbColor={Colors.text}
                accessibilityLabel="Reminders from your buddy"
              />
            }
          />
        </View>

        {/* Profile settings */}
        <SectionHeader title="MY PROFILE" />
        <View style={{ backgroundColor: Colors.surface, marginHorizontal: 16, borderRadius: BorderRadius.lg + 2, overflow: 'hidden', borderWidth: 1, borderColor: Colors.border }}>
          <SettingRow
            icon="person-outline"
            label="Your name"
            value={cleanName(profile?.name) ?? 'Add'}
            onPress={() => {
              setNameDraft(cleanName(profile?.name) ?? '');
              setNameOpen(true);
            }}
          />
          <SettingRow icon="body-outline" label="Body stats" value={profile?.weight_kg ? `${kgToDisplay(profile.weight_kg, profile.weight_unit ?? 'kg')} ${weightLabel(profile.weight_unit ?? 'kg')}` : '—'} onPress={openStatsModal} />
          <SettingRow icon="medical-outline" label="Injuries & limitations" value={`${injuries.length} noted`} onPress={openInjuriesModal} />
          <SettingRow
            icon="accessibility-outline"
            label="Adaptive needs"
            value={disabilities.length === 0 ? 'None' : `${disabilities.length} selected`}
            onPress={openDisabilityModal}
          />
          {/* TODO: Edit schedule — hidden for App Store review, not yet implemented */}
          <SettingRow
            icon="barbell-outline"
            label="Equipment"
            value={equipment.length === 0 ? 'Bodyweight only' : `${equipment.length} item${equipment.length !== 1 ? 's' : ''}`}
            onPress={openEquipmentModal}
          />
          <SettingRow icon="flag-outline" label="Goals" value={goals[0]?.category?.replace(/_/g, ' ') ?? '—'} onPress={openGoalsModal} />
          <SettingRow
            icon="hardware-chip-outline"
            label="Edit training profile"
            value={isPremium ? undefined : 'Premium'}
            onPress={() => {
              if (isPremium) {
                navigation.navigate('ProfileBasics');
              } else {
                promptPremium('Custom AI Workout Plans');
              }
            }}
          />
        </View>

        {/* Devices */}
        <SectionHeader title="DEVICES" />
        <View style={{ backgroundColor: Colors.surface, marginHorizontal: 16, borderRadius: BorderRadius.lg + 2, overflow: 'hidden', borderWidth: 1, borderColor: Colors.border }}>
          <SettingRow
            icon="watch-outline"
            label="Wearables"
            value={connectedWearables.length === 0 ? 'Add' : `${connectedWearables.length} connected`}
            onPress={() => navigation.navigate('Wearables')}
          />
        </View>

        {/* App preferences */}
        <SectionHeader title="PREFERENCES" />
        <View style={{ backgroundColor: Colors.surface, marginHorizontal: 16, borderRadius: BorderRadius.lg + 2, overflow: 'hidden', borderWidth: 1, borderColor: Colors.border }}>
          <SettingRow
            icon="resize-outline"
            label="Units"
            rightElement={
              <View style={{ flexDirection: 'row', borderRadius: 8, overflow: 'hidden', borderWidth: 1, borderColor: Colors.border }}>
                {(['metric', 'imperial'] as const).map((u) => (
                  <TouchableOpacity key={u} onPress={() => setUnits(u)}
                    style={{ paddingHorizontal: 10, paddingVertical: 5, backgroundColor: units === u ? Colors.primary : Colors.surface2 }}>
                    <Text style={{ fontSize: 12, fontWeight: '700', color: units === u ? '#000' : Colors.textSecondary }}>
                      {u === 'metric' ? 'kg/cm' : 'lb/in'}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            }
          />
          <SettingRow
            icon="volume-high-outline"
            label="Voice coaching"
            rightElement={
              <Switch
                value={voiceEnabled}
                onValueChange={setVoiceEnabled}
                trackColor={{ true: Colors.primary, false: Colors.surface3 }}
                thumbColor={Colors.text}
              />
            }
          />
          <SettingRow
            icon="mic-outline"
            label="Trainer voice"
            value={trainerVoiceName(trainerVoiceId)}
            onPress={() => setVoicePickerOpen(true)}
          />
          <SettingRow
            icon="phone-portrait-outline"
            label="Haptics"
            rightElement={
              <Switch
                value={hapticsEnabled}
                onValueChange={setHapticsEnabled}
                trackColor={{ true: Colors.primary, false: Colors.surface3 }}
                thumbColor={Colors.text}
              />
            }
          />
          <SettingRow
            icon="body-outline"
            label="Future You visual"
            rightElement={
              <Switch
                value={futureSelfConsent}
                onValueChange={setFutureSelfConsent}
                trackColor={{ true: Colors.primary, false: Colors.surface3 }}
                thumbColor={Colors.text}
              />
            }
          />
          {/* TODO: Notification settings — hidden for App Store review, not yet implemented */}
        </View>

        {/* Support */}
        <SectionHeader title="SUPPORT" />
        <View style={{ backgroundColor: Colors.surface, marginHorizontal: 16, borderRadius: BorderRadius.lg + 2, overflow: 'hidden', borderWidth: 1, borderColor: Colors.border }}>
          <SettingRow icon="star-outline" label="Rate RYZR" onPress={handleRate} />
          <SettingRow icon="mail-outline" label="Send feedback" onPress={emailFeedback} />
        </View>

        {/* Account */}
        <SectionHeader title="ACCOUNT" />
        <View style={{ backgroundColor: Colors.surface, marginHorizontal: 16, borderRadius: BorderRadius.lg + 2, overflow: 'hidden', borderWidth: 1, borderColor: Colors.border }}>
          {/* TODO: Export my data — hidden for App Store review, not yet implemented */}
          {/* TODO: Change password — hidden for App Store review, not yet implemented */}
          {/* Free users can redeem a code any time, not only from a paywall. */}
          {!isPremium && <PromoCodeRow variant="setting" />}
          <SettingRow icon="log-out-outline" label="Sign out" onPress={handleSignOut} />
        </View>

        {/* Danger zone */}
        <SectionHeader title="DANGER ZONE" />
        <View style={{ backgroundColor: Colors.surface, marginHorizontal: 16, borderRadius: 14, overflow: 'hidden', borderWidth: 1, borderColor: Colors.danger + '44' }}>
          <SettingRow
            icon="trash-outline"
            label="Delete account"
            onPress={() =>
              Alert.alert(
                'Delete Account?',
                'This permanently deletes all your workout data and signs you out. This cannot be undone.',
                [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                      try {
                        await deleteAccount();
                        Alert.alert('Account deleted', 'Your account has been permanently deleted.');
                      } catch {
                        Alert.alert('Error', 'Could not delete account. Please try again or contact support.');
                      }
                    },
                  },
                ]
              )
            }
          />
        </View>

        <Text style={{ color: Colors.muted, fontSize: 12, textAlign: 'center', marginTop: 24 }}>
          RYZR v1.0.8
        </Text>
      </ScrollView>

      {/* Equipment editing modal */}
      <Modal
        visible={equipmentModalVisible}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setEquipmentModalVisible(false)}
      >
        <SafeAreaView style={{ flex: 1, backgroundColor: Colors.background }}>
          {/* Modal header */}
          <View style={{
            flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
            paddingHorizontal: 20, paddingVertical: 16,
            borderBottomWidth: 1, borderBottomColor: Colors.border,
          }}>
            <TouchableOpacity onPress={() => setEquipmentModalVisible(false)}>
              <Text style={{ color: Colors.textSecondary, fontSize: 16 }}>Cancel</Text>
            </TouchableOpacity>
            <Text style={{ color: Colors.text, fontSize: 17, fontWeight: '700' }}>Equipment</Text>
            <TouchableOpacity onPress={saveEquipment}>
              <Text style={{ color: Colors.primary, fontSize: 16, fontWeight: '700' }}>Save</Text>
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40 }}>
            <Text style={{ color: Colors.textSecondary, fontSize: 14, marginBottom: 20, lineHeight: 20 }}>
              Select everything you have access to. Your workout plan and substitute suggestions will update accordingly.
            </Text>

            {/* Bodyweight only toggle */}
            <TouchableOpacity
              onPress={() => { setBodyweightOnly((v) => !v); setDraftEquipment([]); }}
              style={{
                padding: 14, borderRadius: 12, marginBottom: 16,
                backgroundColor: bodyweightOnly ? Colors.primary + '22' : Colors.surface2,
                borderWidth: 1.5, borderColor: bodyweightOnly ? Colors.primary : Colors.border,
                flexDirection: 'row', alignItems: 'center', gap: 12,
              }}
            >
              <Ionicons name="body-outline" size={22} color={bodyweightOnly ? Colors.primary : Colors.textSecondary} />
              <Text style={{ color: Colors.text, fontWeight: '700', fontSize: 15, flex: 1 }}>Bodyweight only</Text>
              {bodyweightOnly && <Ionicons name="checkmark-circle" size={20} color={Colors.primary} />}
            </TouchableOpacity>

            {/* Equipment grid */}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
              {EQUIPMENT_OPTIONS.map((eq) => {
                const isSelected = draftEquipment.includes(eq.id);
                return (
                  <TouchableOpacity
                    key={eq.id}
                    onPress={() => toggleEquipment(eq.id)}
                    style={{
                      width: '47%', padding: 14, borderRadius: 12,
                      backgroundColor: isSelected ? Colors.primary + '22' : Colors.surface2,
                      borderWidth: 1.5, borderColor: isSelected ? Colors.primary : Colors.border,
                      flexDirection: 'row', alignItems: 'center', gap: 10,
                    }}
                  >
                    <Ionicons name={eq.icon} size={20} color={isSelected ? Colors.primary : Colors.textSecondary} />
                    <Text style={{ color: Colors.text, fontWeight: '600', fontSize: 13, flex: 1 }}>{eq.label}</Text>
                    {isSelected && <Ionicons name="checkmark" size={16} color={Colors.primary} />}
                  </TouchableOpacity>
                );
              })}
            </View>
          </ScrollView>
        </SafeAreaView>
      </Modal>

      {/* Body stats modal */}
      <Modal visible={statsModalVisible} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setStatsModalVisible(false)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: Colors.background }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: Colors.border }}>
            <TouchableOpacity onPress={() => setStatsModalVisible(false)}><Text style={{ color: Colors.textSecondary, fontSize: 16 }}>Cancel</Text></TouchableOpacity>
            <Text style={{ color: Colors.text, fontSize: 17, fontWeight: '700' }}>Body Stats</Text>
            <TouchableOpacity onPress={saveStats}><Text style={{ color: Colors.primary, fontSize: 16, fontWeight: '700' }}>Save</Text></TouchableOpacity>
          </View>
          <ScrollView contentContainerStyle={{ padding: 20, gap: 20 }}>
            {/* Weight */}
            <View>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <Text style={{ color: Colors.textSecondary, fontSize: 13, fontWeight: '600', letterSpacing: 0.5 }}>WEIGHT</Text>
                <View style={{ flexDirection: 'row', borderRadius: 8, overflow: 'hidden', borderWidth: 1, borderColor: Colors.border }}>
                  {(['kg', 'lbs'] as const).map((u) => (
                    <TouchableOpacity key={u} onPress={() => toggleDraftWeightUnit(u)} style={{ paddingHorizontal: 12, paddingVertical: 5, backgroundColor: draftWeightUnit === u ? Colors.primary : Colors.surface2 }}>
                      <Text style={{ fontSize: 13, fontWeight: '700', color: draftWeightUnit === u ? '#000' : Colors.textSecondary }}>{u}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
              <TextInput value={draftWeight} onChangeText={setDraftWeight} keyboardType="decimal-pad" placeholder={draftWeightUnit === 'kg' ? 'e.g. 75' : 'e.g. 165'}
                placeholderTextColor={Colors.muted} style={{ backgroundColor: Colors.surface2, borderRadius: 10, borderWidth: 1, borderColor: Colors.border, color: Colors.text, fontSize: 16, paddingHorizontal: 14, paddingVertical: 12 }} />
            </View>
            {/* Height */}
            <View>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <Text style={{ color: Colors.textSecondary, fontSize: 13, fontWeight: '600', letterSpacing: 0.5 }}>HEIGHT</Text>
                <View style={{ flexDirection: 'row', borderRadius: 8, overflow: 'hidden', borderWidth: 1, borderColor: Colors.border }}>
                  {(['cm', 'ft'] as const).map((u) => (
                    <TouchableOpacity key={u} onPress={() => toggleDraftHeightUnit(u)} style={{ paddingHorizontal: 12, paddingVertical: 5, backgroundColor: draftHeightUnit === u ? Colors.primary : Colors.surface2 }}>
                      <Text style={{ fontSize: 13, fontWeight: '700', color: draftHeightUnit === u ? '#000' : Colors.textSecondary }}>{u}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
              {draftHeightUnit === 'cm' ? (
                <TextInput value={draftHeightCm} onChangeText={setDraftHeightCm} keyboardType="decimal-pad" placeholder="e.g. 175"
                  placeholderTextColor={Colors.muted} style={{ backgroundColor: Colors.surface2, borderRadius: 10, borderWidth: 1, borderColor: Colors.border, color: Colors.text, fontSize: 16, paddingHorizontal: 14, paddingVertical: 12 }} />
              ) : (
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <TextInput value={draftHeightFt} onChangeText={setDraftHeightFt} keyboardType="number-pad" placeholder="ft"
                    placeholderTextColor={Colors.muted} style={{ flex: 1, backgroundColor: Colors.surface2, borderRadius: 10, borderWidth: 1, borderColor: Colors.border, color: Colors.text, fontSize: 16, paddingHorizontal: 14, paddingVertical: 12 }} />
                  <TextInput value={draftHeightIn} onChangeText={setDraftHeightIn} keyboardType="number-pad" placeholder="in"
                    placeholderTextColor={Colors.muted} style={{ flex: 1, backgroundColor: Colors.surface2, borderRadius: 10, borderWidth: 1, borderColor: Colors.border, color: Colors.text, fontSize: 16, paddingHorizontal: 14, paddingVertical: 12 }} />
                </View>
              )}
            </View>
          </ScrollView>
        </SafeAreaView>
      </Modal>

      {/* Injuries modal */}
      <Modal visible={injuriesModalVisible} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setInjuriesModalVisible(false)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: Colors.background }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: Colors.border }}>
            <TouchableOpacity onPress={() => setInjuriesModalVisible(false)}><Text style={{ color: Colors.textSecondary, fontSize: 16 }}>Cancel</Text></TouchableOpacity>
            <Text style={{ color: Colors.text, fontSize: 17, fontWeight: '700' }}>Injuries</Text>
            <TouchableOpacity onPress={saveInjuries}><Text style={{ color: Colors.primary, fontSize: 16, fontWeight: '700' }}>Save</Text></TouchableOpacity>
          </View>
          <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40 }}>
            <Text style={{ color: Colors.textSecondary, fontSize: 14, marginBottom: 16, lineHeight: 20 }}>Tap a body part to mark as injured, then set severity.</Text>
            {BODY_PARTS.map((part) => {
              const injury = draftInjuries.find((i) => i.body_part === part);
              return (
                <View key={part} style={{ marginBottom: 10 }}>
                  <TouchableOpacity onPress={() => toggleInjuryPart(part)} style={{ padding: 14, borderRadius: 12, backgroundColor: injury ? Colors.primary + '22' : Colors.surface2, borderWidth: 1.5, borderColor: injury ? Colors.primary : Colors.border, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                    <Ionicons name="medical-outline" size={20} color={injury ? Colors.primary : Colors.textSecondary} />
                    <Text style={{ color: Colors.text, fontWeight: '600', fontSize: 15, flex: 1 }}>{PART_LABELS[part]}</Text>
                    {injury && <Ionicons name="checkmark-circle" size={20} color={Colors.primary} />}
                  </TouchableOpacity>
                  {injury && (
                    <View style={{ flexDirection: 'row', gap: 8, marginTop: 6, paddingLeft: 8 }}>
                      {SEVERITIES.map((s) => (
                        <TouchableOpacity key={s.value} onPress={() => setInjurySeverity(part, s.value)}
                          style={{ flex: 1, paddingVertical: 7, borderRadius: 8, alignItems: 'center', backgroundColor: injury.severity === s.value ? Colors.primary + '33' : Colors.surface2, borderWidth: 1, borderColor: injury.severity === s.value ? Colors.primary : Colors.border }}>
                          <Text style={{ color: injury.severity === s.value ? Colors.primary : Colors.textSecondary, fontSize: 12, fontWeight: '600' }}>{s.label}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  )}
                </View>
              );
            })}
          </ScrollView>
        </SafeAreaView>
      </Modal>

      {/* Goals modal */}
      <Modal visible={goalsModalVisible} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setGoalsModalVisible(false)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: Colors.background }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: Colors.border }}>
            <TouchableOpacity onPress={() => setGoalsModalVisible(false)}><Text style={{ color: Colors.textSecondary, fontSize: 16 }}>Cancel</Text></TouchableOpacity>
            <Text style={{ color: Colors.text, fontSize: 17, fontWeight: '700' }}>Primary Goal</Text>
            <TouchableOpacity onPress={saveGoals}><Text style={{ color: Colors.primary, fontSize: 16, fontWeight: '700' }}>Save</Text></TouchableOpacity>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, paddingBottom: 40, gap: 10 }}>
            {GOAL_OPTIONS.map((g) => (
              <TouchableOpacity key={g.value} onPress={() => setDraftGoalCategory(g.value)}
                style={{ padding: 16, borderRadius: 12, backgroundColor: draftGoalCategory === g.value ? Colors.primary + '22' : Colors.surface2, borderWidth: 1.5, borderColor: draftGoalCategory === g.value ? Colors.primary : Colors.border, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <Text style={{ color: Colors.text, fontWeight: '600', fontSize: 15, flex: 1 }}>{g.label}</Text>
                {draftGoalCategory === g.value && <Ionicons name="checkmark-circle" size={20} color={Colors.primary} />}
              </TouchableOpacity>
            ))}
            {draftGoalCategory === 'specific_activity' && (
              <View style={{ marginTop: 16 }}>
                <Text style={{ color: Colors.textSecondary, fontWeight: '600', marginBottom: 12 }}>WHAT ACTIVITY?</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
                  {ACTIVITIES.map((activity) => (
                    <TouchableOpacity key={activity}
                      accessibilityRole="button" accessibilityState={{ selected: draftActivity === activity }}
                      onPress={() => { setDraftActivity(activity); setDraftCustomActivity(''); }}
                      style={{ maxWidth: '100%', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20,
                        backgroundColor: draftActivity === activity ? Colors.primary + '22' : Colors.surface2,
                        borderWidth: 1.5, borderColor: draftActivity === activity ? Colors.primary : Colors.border }}>
                      <Text style={{ color: draftActivity === activity ? Colors.primary : Colors.text, fontWeight: '600', fontSize: 13 }}>{activity}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
                <TextInput value={draftCustomActivity} placeholder="Or type your own..." placeholderTextColor={Colors.muted}
                  accessibilityLabel="Custom activity"
                  onChangeText={(text) => { setDraftCustomActivity(text); setDraftActivity(''); }}
                  style={{ backgroundColor: Colors.surface2, borderWidth: 1, borderColor: Colors.border, borderRadius: 12, padding: 14, color: Colors.text, fontSize: 15 }} />
              </View>
            )}
          </ScrollView>
        </SafeAreaView>
      </Modal>

      {/* Disabilities editing modal */}
      <Modal
        visible={disabilityModalVisible}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setDisabilityModalVisible(false)}
      >
        <SafeAreaView style={{ flex: 1, backgroundColor: Colors.background }}>
          <View style={{
            flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
            paddingHorizontal: 20, paddingVertical: 16,
            borderBottomWidth: 1, borderBottomColor: Colors.border,
          }}>
            <TouchableOpacity onPress={() => setDisabilityModalVisible(false)}>
              <Text style={{ color: Colors.textSecondary, fontSize: 16 }}>Cancel</Text>
            </TouchableOpacity>
            <Text style={{ color: Colors.text, fontSize: 17, fontWeight: '700' }}>Adaptive Needs</Text>
            <TouchableOpacity onPress={saveDisabilities}>
              <Text style={{ color: Colors.primary, fontSize: 16, fontWeight: '700' }}>Save</Text>
            </TouchableOpacity>
          </View>
          <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40 }}>
            <Text style={{ color: Colors.textSecondary, fontSize: 14, marginBottom: 20, lineHeight: 20 }}>
              Select any conditions that apply. Your AI coach will adapt every workout accordingly.
            </Text>
            {[
              { id: 'wheelchair',        label: 'Wheelchair user' },
              { id: 'amputee_arm_left',  label: 'Missing / prosthetic left arm' },
              { id: 'amputee_arm_right', label: 'Missing / prosthetic right arm' },
              { id: 'amputee_leg_left',  label: 'Missing / prosthetic left leg' },
              { id: 'amputee_leg_right', label: 'Missing / prosthetic right leg' },
              { id: 'visually_impaired', label: 'Visually impaired / blind' },
              { id: 'hearing_impaired',  label: 'Hearing impaired / deaf' },
              { id: 'limited_upper',     label: 'Limited upper body mobility' },
              { id: 'limited_lower',     label: 'Limited lower body mobility' },
            ].map((d) => {
              const isSelected = draftDisabilities.includes(d.id);
              return (
                <TouchableOpacity
                  key={d.id}
                  onPress={() => toggleDisability(d.id)}
                  style={{
                    padding: 16, borderRadius: 12, marginBottom: 10,
                    backgroundColor: isSelected ? Colors.primary + '22' : Colors.surface2,
                    borderWidth: 1.5, borderColor: isSelected ? Colors.primary : Colors.border,
                    flexDirection: 'row', alignItems: 'center', gap: 12,
                  }}
                >
                  <Ionicons name="accessibility-outline" size={20} color={isSelected ? Colors.primary : Colors.textSecondary} />
                  <Text style={{ color: Colors.text, fontWeight: '600', fontSize: 15, flex: 1 }}>{d.label}</Text>
                  {isSelected && <Ionicons name="checkmark-circle" size={20} color={Colors.primary} />}
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </SafeAreaView>
      </Modal>

      <VoicePickerSheet
        visible={voicePickerOpen}
        onClose={() => setVoicePickerOpen(false)}
        isPremium={isPremium}
        onRequirePremium={() => { setVoicePickerOpen(false); setTimeout(() => promptPremium('Coach Voice'), 400); }} // let the sheet close first: iOS drops an Alert raised mid-dismiss
      />
    </SafeAreaView>
  );
}
