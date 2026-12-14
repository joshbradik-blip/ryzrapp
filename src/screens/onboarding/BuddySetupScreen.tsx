import React, { useState } from 'react';
import { Platform, ScrollView, StatusBar, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute } from '@react-navigation/native';
import { BorderRadius, Colors, Fonts } from '../../constants/theme';
import { useAvatar, useAvatarStore } from '../../store/avatarStore';
import { useSettingsStore } from '../../store/settingsStore';
import { askNotificationPermission } from '../../lib/notifications';
import { CompanionArt } from '../../components/avatar/CompanionArt';
import { GradientButton } from '../../components/ui/GradientButton';
import { SectionLabel } from '../../components/ui/SectionLabel';

// The last stop of onboarding (and, from Profile, the widget step on its
// own): put the buddy on the home screen, then let it send reminders.
//
// Android can add a widget in one tap (the launcher shows its own "Add"
// sheet). Apple does not let any app add a widget for you, so on iPhone this
// is the shortest honest path: four big numbered steps in plain words.

type Step = 'widget' | 'reminders';

/** Adds the small widget through the launcher's own sheet. False when the
 *  launcher can't pin widgets, or on a build without the widget module. */
async function pinAndroidWidget(): Promise<boolean> {
  try {
    const { requestPinWidget } = require('react-native-android-widget') as typeof import('react-native-android-widget');
    const { ANDROID_WIDGET_SMALL } = require('../../widgets/AvatarWidget') as typeof import('../../widgets/AvatarWidget');
    return await requestPinWidget({ widgetName: ANDROID_WIDGET_SMALL });
  } catch {
    return false;
  }
}

const IOS_STEPS = [
  'Go to your home screen.',
  'Press and hold an empty spot until the apps start to wiggle.',
  'Tap the "+" or "Edit" button at the top, then "Add Widget".',
  'Type RYZR in the search box, then tap "Add Widget".',
];

const ANDROID_STEPS = [
  'Go to your home screen.',
  'Press and hold an empty spot.',
  'Tap "Widgets".',
  'Find RYZR, then press and hold the widget and drag it onto your screen.',
];

function NumberedSteps({ steps }: { steps: string[] }) {
  return (
    <View style={{ gap: 12, marginTop: 20 }}>
      {steps.map((text, i) => (
        <View
          key={text}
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
          <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: Colors.primary, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: Colors.onPrimary, fontFamily: Fonts.black, fontSize: 20 }}>{i + 1}</Text>
          </View>
          <Text style={{ flex: 1, color: Colors.text, fontFamily: Fonts.medium, fontSize: 18, lineHeight: 25 }}>{text}</Text>
        </View>
      ))}
    </View>
  );
}

function TextButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      accessibilityRole="button"
      style={{ minHeight: 52, alignItems: 'center', justifyContent: 'center' }}
    >
      <Text style={{ color: Colors.textSecondary, fontFamily: Fonts.bold, fontSize: 18 }}>{label}</Text>
    </TouchableOpacity>
  );
}

export function BuddySetupScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const fromProfile = (route.params as { from?: string } | undefined)?.from === 'profile';
  const avatar = useAvatar();
  const name = avatar.character.name;
  const finishSetup = useAvatarStore((s) => s.finishSetup);
  const setBuddyReminders = useSettingsStore((s) => s.setBuddyReminders);

  const [step, setStep] = useState<Step>('widget');
  // Android: after the one-tap attempt, what happened.
  const [pinResult, setPinResult] = useState<'added' | 'manual' | null>(null);
  const [remindersDenied, setRemindersDenied] = useState(false);

  const done = () => {
    if (fromProfile) navigation.goBack();
    else finishSetup();
  };

  const afterWidget = () => (fromProfile ? done() : setStep('reminders'));

  const addOnAndroid = async () => {
    const ok = await pinAndroidWidget();
    setPinResult(ok ? 'added' : 'manual');
  };

  const turnOnReminders = async () => {
    const granted = await askNotificationPermission();
    setBuddyReminders(true);
    if (granted) done();
    else setRemindersDenied(true);
  };

  const preview = (
    <View style={{ alignItems: 'center', marginTop: 24 }}>
      <View
        style={{
          width: 196,
          padding: 12,
          borderRadius: 28,
          backgroundColor: Colors.surface,
          borderWidth: 1,
          borderColor: Colors.border,
          alignItems: 'center',
        }}
        accessible
        accessibilityLabel={`Preview of the ${name} widget`}
      >
        <CompanionArt
          character={avatar.character.id}
          stage={avatar.stage}
          mood={avatar.mood}
          glow={avatar.glow}
          size={172}
          radius={20}
          crack={avatar.stage.index === 0 ? avatar.progressToNext : 0}
        />
        <Text style={{ color: Colors.text, fontFamily: Fonts.black, fontSize: 18, marginTop: 8 }}>{avatar.stageName}</Text>
      </View>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: Colors.background }}>
      <StatusBar barStyle="light-content" backgroundColor={Colors.background} />
      <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
        <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 16, paddingBottom: 24 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <SectionLabel>{step === 'widget' ? 'Home screen' : 'Reminders'}</SectionLabel>
            {!fromProfile && (
              <Text style={{ color: Colors.textSecondary, fontFamily: Fonts.mono, fontSize: 13 }}>
                {step === 'widget' ? 'STEP 1 OF 2' : 'STEP 2 OF 2'}
              </Text>
            )}
          </View>

          {step === 'widget' ? (
            <>
              <Text style={{ color: Colors.text, fontFamily: Fonts.black, fontSize: 32, lineHeight: 38 }}>
                Keep {name} on your home screen
              </Text>
              <Text style={{ color: Colors.textSecondary, fontFamily: Fonts.regular, fontSize: 18, lineHeight: 25, marginTop: 8 }}>
                See how {name} is doing every time you pick up your phone. Tap it to open RYZR.
              </Text>
              {preview}
              {Platform.OS === 'ios' && <NumberedSteps steps={IOS_STEPS} />}
              {Platform.OS === 'android' && pinResult === 'added' && (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 20, backgroundColor: Colors.success + '1F', borderRadius: BorderRadius.lg, padding: 14 }}>
                  <Ionicons name="checkmark-circle" size={28} color={Colors.success} />
                  <Text style={{ flex: 1, color: Colors.text, fontFamily: Fonts.medium, fontSize: 18, lineHeight: 25 }}>
                    If you tapped "Add", {name} is now on your home screen.
                  </Text>
                </View>
              )}
              {Platform.OS === 'android' && pinResult === 'manual' && (
                <>
                  <Text style={{ color: Colors.text, fontFamily: Fonts.medium, fontSize: 18, lineHeight: 25, marginTop: 20 }}>
                    Your phone needs you to add it yourself. It only takes a moment:
                  </Text>
                  <NumberedSteps steps={ANDROID_STEPS} />
                </>
              )}
            </>
          ) : (
            <>
              <Text style={{ color: Colors.text, fontFamily: Fonts.black, fontSize: 32, lineHeight: 38 }}>
                Let {name} remind you
              </Text>
              <Text style={{ color: Colors.textSecondary, fontFamily: Fonts.regular, fontSize: 18, lineHeight: 25, marginTop: 8 }}>
                If you miss a couple of days, {name} will send you a friendly reminder in the evening. Never more than one a day, and you can turn it off in your Profile.
              </Text>
              {preview}
              {remindersDenied && (
                <Text style={{ color: Colors.text, fontFamily: Fonts.medium, fontSize: 18, lineHeight: 25, marginTop: 20 }}>
                  Your phone has notifications turned off for RYZR. You can turn them on in your phone's Settings app, under RYZR, then Notifications.
                </Text>
              )}
            </>
          )}
        </ScrollView>

        <View style={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 12, gap: 4 }}>
          {step === 'widget' ? (
            Platform.OS === 'android' && pinResult === null ? (
              <>
                <GradientButton title="Add to home screen" icon="add-circle" onPress={addOnAndroid} />
                <TextButton label={fromProfile ? 'Close' : 'Skip for now'} onPress={afterWidget} />
              </>
            ) : (
              <>
                <GradientButton title={fromProfile ? 'Done' : 'Next'} icon={fromProfile ? 'checkmark' : 'arrow-forward'} onPress={afterWidget} />
                {!fromProfile && <TextButton label="Skip for now" onPress={afterWidget} />}
              </>
            )
          ) : remindersDenied ? (
            <GradientButton title="Continue" icon="arrow-forward" onPress={done} />
          ) : (
            <>
              <GradientButton title="Yes, remind me" icon="notifications" onPress={turnOnReminders} />
              <TextButton
                label="No thanks"
                onPress={() => {
                  setBuddyReminders(false);
                  done();
                }}
              />
            </>
          )}
        </View>
      </SafeAreaView>
    </View>
  );
}
