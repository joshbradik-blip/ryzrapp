import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, KeyboardAvoidingView, ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useIsFocused } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';
import type { InjurySeverity, OnboardingStackParamList } from '../../types';
import { GradientButton } from '../../components/ui/GradientButton';
import { SectionLabel } from '../../components/ui/SectionLabel';
import { CoachRyzPortrait } from '../../components/onboarding/CoachRyzPortrait';
import { BorderRadius, Colors, Fonts } from '../../constants/theme';
import { COACH_RYZ_VOICE_ID } from '../../constants/voices';
import { readSetupAnswer } from '../../lib/anthropic';
import { logFunnelStep, useFunnelStep } from '../../lib/funnel';
import { humanizeBodyPart } from '../../lib/injuries';
import {
  REVIEW_LABELS, REVIEW_ORDER, SEVERITY_LABELS, STEPS, STEP_ORDER, SetupDraft, StepId,
  acknowledge, describe, isAnswered, mergeDraft, missedLine, nextStep, questionFor, quickFor, spoken, toProfile,
} from '../../lib/guidedSetup';
import { speakAs, stopSpeaking } from '../../lib/voice';
import { useAuthStore } from '../../store/authStore';
import { cleanName, firstNameOf, useProfileStore } from '../../store/profileStore';
import { useSettingsStore } from '../../store/settingsStore';

type Props = {
  navigation: NativeStackNavigationProp<OnboardingStackParamList, 'GuidedSetup'>;
};

type How = 'voice' | 'typed' | 'tap';

const INTRO = "I'm Coach Ryz. I'll ask a few quick questions and fill everything in for you.";
const REVIEW_LINE = 'Did I get this right? Tap anything to change it.';

const newId = () => Math.random().toString(36).slice(2);

/**
 * Setup by conversation. Coach Ryz asks one question at a time, out loud and on
 * screen; the user talks, taps or types; and everything he heard is shown back
 * for a yes before any of it is saved. Saves the same fields as the typed
 * questionnaire and hands over to the same plan generation.
 */
export function GuidedSetupScreen({ navigation }: Props) {
  useFunnelStep('guided_setup_viewed');
  const store = useProfileStore();
  const accountName = useAuthStore((s) => s.session?.user?.user_metadata?.name as string | undefined);
  const isFocused = useIsFocused();

  const [draft, setDraft] = useState<SetupDraft>(() => {
    const known = firstNameOf(store.profile?.name) ?? firstNameOf(accountName);
    return known ? { name: known } : {};
  });
  const [asked, setAsked] = useState<StepId[]>([]);
  // null = the review.
  const [step, setStep] = useState<StepId | null>(() => nextStep(draft, []));
  const [editing, setEditing] = useState(false);
  const [lead, setLead] = useState(draft.name ? `Hi ${draft.name}. ${INTRO}` : `Hi. ${INTRO}`);
  const [notice, setNotice] = useState<string | null>(null);
  const [misses, setMisses] = useState(0);
  const [typed, setTyped] = useState('');
  const [listening, setListening] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [talking, setTalking] = useState(false);
  const [micBlocked, setMicBlocked] = useState(false);
  const [muted, setMuted] = useState(() => !useSettingsStore.getState().voiceEnabled);

  const transcript = useRef('');
  /** Set when listening is dropped on purpose, so its ending is ignored. */
  const dropped = useRef(false);
  const mounted = useRef(true);
  /** Bumped whenever the question changes, so a late answer is not applied to
   *  a question the user has already left. */
  const turn = useRef(0);
  const micTurn = useRef(0);
  const beforeEdit = useRef<SetupDraft | null>(null);
  const scroll = useRef<ScrollView>(null);

  const question = step ? questionFor(step, draft, editing) : REVIEW_LINE;

  // ── Ryz's voice ──
  const say = useCallback((text: string) => {
    setTalking(true);
    speakAs(COACH_RYZ_VOICE_ID, spoken(text), () => { if (mounted.current) setTalking(false); });
  }, []);
  const hush = useCallback(() => {
    setTalking(false);
    stopSpeaking();
  }, []);

  useEffect(() => {
    if (!isFocused || muted) { hush(); return; }
    say(`${lead} ${question}`);
    // Speaks once per question, not on every keystroke or list change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, question, lead, muted, isFocused]);

  /** Shows a problem and says it too: the people this is for may be listening. */
  const tell = (line: string) => {
    setNotice(line);
    if (!muted) say(line);
  };

  const dropMic = useCallback(() => {
    micTurn.current += 1;
    dropped.current = true;
    setListening(false);
    try { ExpoSpeechRecognitionModule.abort(); } catch { /* nothing was listening */ }
  }, []);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      dropped.current = true;
      try { ExpoSpeechRecognitionModule.abort(); } catch { /* nothing was listening */ }
      stopSpeaking();
    };
  }, []);

  useEffect(() => { if (!isFocused) dropMic(); }, [isFocused, dropMic]);

  // ── Moving between questions ──
  const goTo = (next: StepId | null, isEdit = false) => {
    turn.current += 1;
    setThinking(false);
    setStep(next);
    setEditing(isEdit);
    setMisses(0);
    setNotice(null);
    setTyped('');
    scroll.current?.scrollTo({ y: 0, animated: false });
    if (next === null) logFunnelStep('guided_setup_review_viewed');
  };

  const accept = (patch: Partial<SetupDraft>, how: How) => {
    if (!step) return;
    const after = mergeDraft(draft, patch, editing);
    const askedNow = asked.includes(step) ? asked : [...asked, step];
    setDraft(after);
    setAsked(askedNow);
    setLead(acknowledge(draft, after));
    logFunnelStep('guided_setup_answered', { step, how }, false);
    if (!isAnswered(step, after)) { goTo(step, editing); return; }
    goTo(nextStep(after, askedNow));
  };

  const submit = async (said: string, how: How) => {
    const text = said.trim();
    if (!text || !step || thinking) return;
    hush();
    setNotice(null);
    setTyped(text);
    setThinking(true);
    const mine = turn.current;
    const current = () => mounted.current && mine === turn.current;
    try {
      const patch = await readSetupAnswer(step, text, draft, editing);
      if (!current()) return;
      if (Object.keys(patch).length === 0) {
        const count = misses + 1;
        setMisses(count);
        tell(missedLine(step, count));
        logFunnelStep('guided_setup_missed', { step, how }, false);
        return;
      }
      accept(patch, how);
    } catch {
      if (current()) tell("I can't reach the internet right now. Your answer is still in the box, so try sending it again.");
    } finally {
      if (current()) setThinking(false);
    }
  };

  const back = useCallback(() => {
    hush();
    dropMic();
    if (editing) {
      // Leaving halfway through a change puts the old answer back.
      if (beforeEdit.current) setDraft(beforeEdit.current);
      goTo(null);
      return true;
    }
    const at = step ? asked.indexOf(step) : asked.length;
    const previous = asked[(at === -1 ? asked.length : at) - 1];
    if (!previous) { navigation.goBack(); return true; }
    setAsked(asked.slice(0, asked.indexOf(previous)));
    setLead('No problem, let\'s go back.');
    goTo(previous);
    return true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing, step, asked, navigation, hush, dropMic]);

  useEffect(() => {
    if (!isFocused) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', back);
    return () => sub.remove();
  }, [isFocused, back]);

  // ── Microphone ──
  const listen = async () => {
    const mine = ++micTurn.current;
    hush();
    setNotice(null);
    try {
      const permission = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (!mounted.current || mine !== micTurn.current) return;
      if (!permission.granted || !ExpoSpeechRecognitionModule.isRecognitionAvailable()) {
        setMicBlocked(true);
        setNotice("I can't use the microphone on this phone right now. You can tap or type your answers instead.");
        logFunnelStep('guided_setup_mic_denied');
        return;
      }
      transcript.current = '';
      dropped.current = false;
      setTyped('');
      setListening(true);
      ExpoSpeechRecognitionModule.start({
        lang: 'en-US',
        interimResults: true,
        continuous: false,
        // Leave room to pause and think before Android decides they're done.
        androidIntentOptions: {
          EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS: 3000,
          EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS: 3000,
        },
      });
    } catch {
      if (!mounted.current) return;
      setListening(false);
      setMicBlocked(true);
      setNotice("I can't use the microphone on this phone right now. You can tap or type your answers instead.");
    }
  };

  useSpeechRecognitionEvent('result', (event) => {
    if (dropped.current) return;
    transcript.current = event.results?.[0]?.transcript ?? transcript.current;
    setTyped(transcript.current);
  });
  useSpeechRecognitionEvent('end', () => {
    if (dropped.current) return;
    dropped.current = true;
    setListening(false);
    const heard = transcript.current.trim();
    if (heard) submit(heard, 'voice');
    else tell("I didn't hear anything. Tap the button, then start talking.");
  });
  useSpeechRecognitionEvent('error', (event) => {
    if (dropped.current) return;
    // Something was heard before the error: let 'end' use it.
    if (transcript.current.trim()) return;
    dropped.current = true;
    setListening(false);
    tell(
      event.error === 'network'
        ? "I can't hear you without internet right now. Tap or type your answer, or try again in a moment."
        : "I didn't hear anything. Tap the button, then start talking.",
    );
  });

  // ── Leaving ──
  const typeInstead = () => {
    hush();
    dropMic();
    logFunnelStep('guided_setup_typed_instead', { step: step ?? 'review' }, false);
    // Carry over what the form's first page can show. Only as a set: saving one
    // of them alone would fill the rest with the store's stand-in values.
    if (draft.age !== undefined && draft.height_cm !== undefined && draft.weight_kg !== undefined) {
      store.setProfile({
        name: draft.name ?? '', age: draft.age, height_cm: draft.height_cm, weight_kg: draft.weight_kg,
        ...(draft.sex ? { sex: draft.sex } : {}), ...(draft.fitness_level ? { fitness_level: draft.fitness_level } : {}),
      });
    }
    navigation.navigate('ProfileBasics');
  };

  const confirm = () => {
    const result = toProfile(draft, newId);
    if (!result) return;
    hush();
    store.setProfile({ ...result.profile, name: cleanName(result.profile.name) ?? '' });
    store.setInjuries(result.injuries);
    store.setDisabilities(result.disabilities);
    store.setSchedulePrefs(result.schedule);
    store.setEquipment(result.equipment);
    store.setGoals(result.goals);
    logFunnelStep('guided_setup_confirmed');
    navigation.navigate('GeneratingPlan');
  };

  const setSeverity = (part: string, severity: InjurySeverity) =>
    setDraft((d) => ({ ...d, injuries: d.injuries?.map((i) => (i.body_part === part ? { ...i, severity } : i)) }));

  const busy = thinking || listening;
  const done = STEP_ORDER.filter((s) => isAnswered(s, draft) && (s !== 'injuries' || asked.includes('injuries'))).length;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: Colors.background }}>
      {/* Padding on Android too: the app is edge-to-edge, so the window does not
          shrink for the keyboard by itself. */}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        {/* Top bar */}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16 }}>
          <TouchableOpacity onPress={back} accessibilityRole="button" accessibilityLabel="Back" style={{ width: 48, height: 48, justifyContent: 'center' }}>
            <Ionicons name="chevron-back" size={28} color={Colors.text} />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setMuted((m) => !m)}
            accessibilityRole="button"
            accessibilityLabel={muted ? "Turn Coach Ryz's voice on" : "Turn Coach Ryz's voice off"}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 48, paddingHorizontal: 8 }}
          >
            <Ionicons name={muted ? 'volume-mute' : 'volume-high'} size={22} color={Colors.ice} />
            <Text style={{ color: Colors.ice, fontFamily: Fonts.bold, fontSize: 15 }}>{muted ? 'Voice off' : 'Voice on'}</Text>
          </TouchableOpacity>
        </View>
        <View style={{ height: 4, marginHorizontal: 20, borderRadius: 2, backgroundColor: Colors.surface3 }}>
          <View style={{ height: 4, borderRadius: 2, width: `${(done / STEP_ORDER.length) * 100}%`, backgroundColor: Colors.primary }} />
        </View>

        <ScrollView ref={scroll} contentContainerStyle={{ padding: 20, paddingBottom: 32 }} keyboardShouldPersistTaps="handled">
          {/* Ryz and his line */}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <CoachRyzPortrait size={88} talking={talking} />
            <Text style={{ flex: 1, color: Colors.textSecondary, fontFamily: Fonts.medium, fontSize: 16, lineHeight: 22 }}>
              {step ? lead : "That's everything I need."}
            </Text>
          </View>
          <Text accessibilityRole="header" style={{ color: Colors.text, fontFamily: Fonts.black, fontSize: 28, lineHeight: 34, marginTop: 18 }}>
            {question}
          </Text>

          {step ? (
            <>
              <Text style={{ color: Colors.textSecondary, fontFamily: Fonts.regular, fontSize: 16, lineHeight: 22, marginTop: 8 }}>
                {STEPS[step].hint}
              </Text>

              {notice && (
                <View accessibilityLiveRegion="polite" style={{ marginTop: 16, padding: 14, borderRadius: BorderRadius.lg, backgroundColor: Colors.surface2, borderWidth: 1, borderColor: Colors.warning }}>
                  <Text style={{ color: Colors.text, fontFamily: Fonts.medium, fontSize: 16, lineHeight: 22 }}>{notice}</Text>
                </View>
              )}

              {/* Tap an answer */}
              <View style={{ gap: 10, marginTop: 20 }}>
                {quickFor(step, draft, editing).map((q) => (
                  <TouchableOpacity
                    key={q.label}
                    disabled={busy}
                    onPress={() => { hush(); accept(q.patch, 'tap'); }}
                    accessibilityRole="button"
                    style={{
                      minHeight: 56, borderRadius: BorderRadius.lg, paddingHorizontal: 18, paddingVertical: 14, justifyContent: 'center',
                      backgroundColor: Colors.surface, borderWidth: 1.5, borderColor: Colors.border, opacity: busy ? 0.5 : 1,
                    }}
                  >
                    <Text style={{ color: Colors.text, fontFamily: Fonts.bold, fontSize: 17 }}>{q.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              {/* What he heard, or type it */}
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
                <TextInput
                  value={typed}
                  onChangeText={setTyped}
                  onFocus={hush}
                  editable={!busy}
                  multiline
                  placeholder={listening ? 'Listening…' : 'Or type your answer here'}
                  placeholderTextColor={Colors.muted}
                  accessibilityLabel="Your answer"
                  style={{
                    flex: 1, minHeight: 56, maxHeight: 140, borderRadius: BorderRadius.lg, paddingHorizontal: 16, paddingVertical: 16,
                    backgroundColor: Colors.surface2, borderWidth: 1, borderColor: Colors.border, color: Colors.text,
                    fontFamily: Fonts.regular, fontSize: 17, textAlignVertical: 'center',
                  }}
                />
                {!!typed.trim() && !busy && (
                  <TouchableOpacity
                    onPress={() => submit(typed, 'typed')}
                    accessibilityRole="button"
                    accessibilityLabel="Send answer"
                    style={{ width: 56, height: 56, borderRadius: BorderRadius.lg, backgroundColor: Colors.surface3, alignItems: 'center', justifyContent: 'center' }}
                  >
                    <Ionicons name="arrow-up" size={24} color={Colors.text} />
                  </TouchableOpacity>
                )}
              </View>
            </>
          ) : (
            <View style={{ gap: 10, marginTop: 20 }}>
              {REVIEW_ORDER.map((s) => (
                <View key={s} style={{ backgroundColor: Colors.surface, borderRadius: BorderRadius.lg, borderWidth: 1, borderColor: Colors.border }}>
                  <TouchableOpacity
                    onPress={() => { beforeEdit.current = draft; setLead("Sure, let's fix that."); goTo(s, true); }}
                    accessibilityRole="button"
                    accessibilityLabel={`${REVIEW_LABELS[s]}: ${describe(s, draft)}. Tap to change.`}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingHorizontal: 16, paddingVertical: 12 }}
                  >
                    <View style={{ flex: 1 }}>
                      <SectionLabel>{REVIEW_LABELS[s]}</SectionLabel>
                      <Text style={{ color: Colors.text, fontFamily: Fonts.bold, fontSize: 18, lineHeight: 24, marginTop: 4 }}>{describe(s, draft)}</Text>
                    </View>
                    <Text style={{ color: Colors.ice, fontFamily: Fonts.bold, fontSize: 15 }}>Change</Text>
                  </TouchableOpacity>
                  {s === 'injuries' && draft.injuries?.map((i) => (
                    <View key={i.body_part} style={{ paddingHorizontal: 16, paddingBottom: 14 }}>
                      <Text style={{ color: Colors.textSecondary, fontFamily: Fonts.medium, fontSize: 15, marginBottom: 8 }}>
                        {`How careful should I be with: ${humanizeBodyPart(i.body_part)}?`}
                      </Text>
                      <View style={{ flexDirection: 'row', gap: 8 }}>
                        {(Object.keys(SEVERITY_LABELS) as InjurySeverity[]).map((v) => {
                          const on = i.severity === v;
                          return (
                            <TouchableOpacity
                              key={v}
                              onPress={() => setSeverity(i.body_part, v)}
                              accessibilityRole="radio"
                              accessibilityState={{ checked: on }}
                              style={{
                                flex: 1, minHeight: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4,
                                backgroundColor: on ? Colors.warning + '22' : Colors.surface2, borderWidth: 1.5, borderColor: on ? Colors.warning : Colors.border,
                              }}
                            >
                              <Text style={{ color: on ? Colors.warning : Colors.text, fontFamily: Fonts.bold, fontSize: 13, textAlign: 'center' }}>{SEVERITY_LABELS[v]}</Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    </View>
                  ))}
                </View>
              ))}
            </View>
          )}
        </ScrollView>

        {/* The one big action */}
        <View style={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: 8, borderTopWidth: 1, borderTopColor: Colors.border }}>
          {!step ? (
            <GradientButton title="Yes, build my plan" onPress={confirm} />
          ) : thinking ? (
            <View style={{ minHeight: 64, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
              <ActivityIndicator color={Colors.primary} />
              <Text style={{ color: Colors.text, fontFamily: Fonts.bold, fontSize: 17 }}>Got it, one second…</Text>
            </View>
          ) : !micBlocked && (
            <TouchableOpacity
              onPress={() => (listening ? ExpoSpeechRecognitionModule.stop() : listen())}
              activeOpacity={0.85}
              accessibilityRole="button"
              style={{
                minHeight: 64, borderRadius: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10,
                backgroundColor: listening ? Colors.text : Colors.primary,
              }}
            >
              <Ionicons name={listening ? 'stop' : 'mic'} size={26} color={listening ? Colors.background : Colors.onPrimary} />
              <Text style={{ color: listening ? Colors.background : Colors.onPrimary, fontFamily: Fonts.black, fontSize: 20 }}>
                {listening ? "Tap when you're done" : 'Tap to talk'}
              </Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity onPress={typeInstead} disabled={thinking} accessibilityRole="button" style={{ minHeight: 48, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: Colors.textSecondary, fontFamily: Fonts.bold, fontSize: 16 }}>Fill in the form myself</Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
