import React, { useEffect, useRef, useState } from 'react';
import { Animated, View, Text, TouchableOpacity, ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BorderRadius, Colors, Fonts } from '../../constants/theme';
import { SectionLabel } from '../ui/SectionLabel';
import { STAGES, dayKey } from '../../lib/avatar';
import type { Milestone } from '../../lib/avatarMood';
import { avatarTransitionUrl } from '../../lib/avatarMedia';
import { trackEvent } from '../../lib/funnel';
import { CompanionState, useAvatarStore } from '../../store/avatarStore';
import { CompanionArt } from './CompanionArt';
import { CompanionMoment } from './CompanionMoment';

interface Props {
  avatar: CompanionState;
  /**
   * `row`: creature beside its text, full width (the launch screen).
   * `tile`: creature on top, text below, filling a bento cell.
   */
  variant?: 'row' | 'tile';
  /** Opens the avatar sheet. */
  onPress?: () => void;
  /** False while the screen holding the card is covered by another. Moments
   *  wait until it is back in view, and clear once it has been left. */
  active?: boolean;
  style?: ViewStyle;
}

/**
 * The companion's home on the launch screen: the creature in today's mood, one
 * line from it, and a chip saying why ("4-day streak", "Slept 5h 40m").
 *
 * Moments are celebrated here rather than on a screen of their own — a
 * stage-up (with its play-once clip when one exists), a milestone unlock,
 * waking up after a break. The card already has the user's attention and the
 * creature is right there, so the moment lands without interrupting anyone.
 */
export function AvatarCard({ avatar, variant = 'row', onPress, active = true, style }: Props) {
  const seenStage = useAvatarStore((s) => s.seenStage);
  const setSeenStage = useAvatarStore((s) => s.setSeenStage);
  const introSeenAt = useAvatarStore((s) => s.introSeenAt);
  const hatchedAt = useAvatarStore((s) => s.hatchedAt);
  const markHatched = useAvatarStore((s) => s.markHatched);
  const seenMilestones = useAvatarStore((s) => s.seenMilestones);
  const setSeenMilestones = useAvatarStore((s) => s.setSeenMilestones);
  const wakeSeenDay = useAvatarStore((s) => s.wakeSeenDay);
  const markWakeSeen = useAvatarStore((s) => s.markWakeSeen);
  const moodLogged = useAvatarStore((s) => s.moodLogged);
  const setMoodLogged = useAvatarStore((s) => s.setMoodLogged);

  const { moodInfo } = avatar;
  const today = dayKey();

  // Banners are driven by local state, not by comparing against the
  // persisted "seen" values directly. Marking a moment seen is what stops it
  // showing again on the next launch, but it also makes that comparison
  // false straight away — reading it directly would flash the banner for a
  // single frame. Holding it locally keeps it up while the card is on screen.
  const [change, setChange] = useState<{ kind: 'grew' | 'slipped'; index: number } | null>(null);
  const [moment, setMoment] = useState<string | null>(null);
  const [unlocked, setUnlocked] = useState<Milestone | null>(null);
  const [woke, setWoke] = useState(false);

  // Before the first-open pop-up has run, it owns the hatch; nothing here
  // may celebrate ahead of it.
  const ready = !!introSeenAt && active;

  useEffect(() => {
    if (active) return;
    setChange(null);
    setMoment(null);
    setUnlocked(null);
    setWoke(false);
  }, [active]);

  useEffect(() => {
    if (!ready || avatar.stage.index === seenStage) return;
    const grew = avatar.stage.index > seenStage;
    setChange({ kind: grew ? 'grew' : 'slipped', index: avatar.stage.index });
    if (grew) {
      const from = STAGES[avatar.stage.index - 1];
      setMoment(avatarTransitionUrl(avatar.character.id, from.id, avatar.stage.id));
      if (!hatchedAt) {
        markHatched();
        trackEvent('avatar_hatched', { character: avatar.character.id, source: 'workout' });
      }
    }
    setSeenStage(avatar.stage.index);
  }, [ready, avatar.stage.index, seenStage, setSeenStage, hatchedAt, markHatched, avatar.character.id, avatar.stage.id]);

  const earnedCount = avatar.milestones.earned.length;
  useEffect(() => {
    if (!ready || earnedCount <= seenMilestones) return;
    const newest = avatar.milestones.earned[earnedCount - 1];
    // Hatching is its own moment (the stage-up above); only gear gets this one.
    if (newest.id !== 'hatch') {
      setUnlocked(newest);
      trackEvent('avatar_milestone_unlocked', { milestone: newest.id, workouts: avatar.lifetimeWorkouts });
    }
    setSeenMilestones(earnedCount);
  }, [ready, earnedCount, seenMilestones, setSeenMilestones, avatar.milestones.earned, avatar.lifetimeWorkouts]);

  useEffect(() => {
    if (!ready || !moodInfo.wokeUp || wakeSeenDay === today) return;
    setWoke(true);
    markWakeSeen(today);
  }, [ready, moodInfo.wokeUp, wakeSeenDay, today, markWakeSeen]);

  // Once a day per mood, for analytics.
  useEffect(() => {
    const key = `${today}:${moodInfo.variant}`;
    if (moodLogged === key) return;
    trackEvent('avatar_mood_shown', { mood: moodInfo.mood, variant: moodInfo.variant, wearable: moodInfo.night !== null });
    setMoodLogged(key);
  }, [today, moodInfo.variant, moodInfo.mood, moodInfo.night, moodLogged, setMoodLogged]);

  // A mood that changes while the card is up (health data synced, a
  // workout finished) gets one small pop so the change is noticed.
  const pop = useRef(new Animated.Value(1)).current;
  const lastVariant = useRef(moodInfo.variant);
  useEffect(() => {
    if (lastVariant.current === moodInfo.variant) return;
    lastVariant.current = moodInfo.variant;
    Animated.sequence([
      Animated.timing(pop, { toValue: 1.06, duration: 160, useNativeDriver: true }),
      Animated.spring(pop, { toValue: 1, friction: 4, useNativeDriver: true }),
    ]).start();
  }, [moodInfo.variant, pop]);

  const grewUp = change?.kind === 'grew' && change.index === avatar.stage.index;
  const slipped = change?.kind === 'slipped' && change.index === avatar.stage.index;
  const unhatched = avatar.lifetimeWorkouts === 0;

  // Warn once a few days have gone by, so the slip is never a surprise.
  const slipWarning =
    !slipped && !unhatched && avatar.slipsInDays !== null && (avatar.daysSinceWorkout ?? 0) >= 3
      ? avatar.stage.index > 0
        ? `Slips back to ${avatar.slipToName} in ${avatar.slipsInDays} ${avatar.slipsInDays === 1 ? 'day' : 'days'}. One workout keeps it.`
        : `One workout in the next ${avatar.slipsInDays} ${avatar.slipsInDays === 1 ? 'day' : 'days'} keeps its progress.`
      : null;

  const asleep = avatar.mood === 'sleepy' || avatar.mood === 'cold';
  const gear = avatar.milestones.earned.map((m) => m.id);

  // The tile measures its own width so the creature can fill it: a bento
  // cell's width depends on the phone.
  const [tileWidth, setTileWidth] = useState(0);

  const art = (size: number) => (
    <Animated.View style={{ width: size, height: size, transform: [{ scale: pop }] }}>
      <CompanionArt
        character={avatar.character.id}
        stage={avatar.stage}
        mood={avatar.mood}
        glow={avatar.glow}
        size={size}
        radius={BorderRadius.lg}
        crack={avatar.stage.index === 0 ? avatar.progressToNext : 0}
        gear={gear}
      />
      {moment && (
        <CompanionMoment url={moment} size={size} radius={BorderRadius.lg} onDone={() => setMoment(null)} />
      )}
    </Animated.View>
  );

  const chip = !!moodInfo.reason && (
    <View style={{
      alignSelf: 'flex-start',
      marginTop: 8,
      paddingHorizontal: 9,
      paddingVertical: 4,
      borderRadius: 8,
      backgroundColor: Colors.surface3,
    }}>
      <Text style={{ color: moodInfo.recovering ? Colors.iceSoft : Colors.ice, fontFamily: Fonts.monoBold, fontSize: 11 }}>
        {moodInfo.reason.toUpperCase()}
      </Text>
    </View>
  );

  const progress = (
    <View style={{ marginTop: 10 }}>
      <View style={{ height: 6, borderRadius: 3, backgroundColor: Colors.surface3, overflow: 'hidden' }}>
        <View
          // A sliver of fill at 0 reads as "started", which is truer than an
          // empty bar for someone who has just opened the app.
          style={{ width: `${Math.max(3, (unhatched ? 0 : avatar.progressToNext) * 100)}%`, height: '100%', backgroundColor: Colors.primary }}
        />
      </View>
      <Text style={{ color: Colors.textSecondary, fontFamily: Fonts.mono, fontSize: 11, marginTop: 6 }}>
        {unhatched
          ? 'FIRST WORKOUT HATCHES IT'
          : avatar.maxed || avatar.nextStageAt === null
            ? `${avatar.vitality} VITALITY · FULLY GROWN`
            : `${avatar.vitality} / ${avatar.nextStageAt} → ${(avatar.nextStageName ?? '').toUpperCase()}`}
      </Text>
    </View>
  );

  const bannerText = grewUp
    ? avatar.stage.index === 1 ? `${avatar.name} hatched! 🔥` : `${avatar.name} grew into ${avatar.stageName} 🔥`
    : slipped
      ? `${avatar.name} shrank back to ${avatar.stageName}. A workout starts it growing again.`
      : unlocked
        ? `Unlocked: ${unlocked.title}. ${unlocked.detail}`
        : woke
          ? `You're back! ${avatar.name} is wide awake.`
          : slipWarning;
  const bannerColor = grewUp || unlocked || woke ? Colors.primary : Colors.danger;
  const banner = bannerText && (
    <View style={{
      marginTop: 12,
      backgroundColor: bannerColor + '1F',
      borderRadius: 10,
      paddingVertical: 9,
      paddingHorizontal: 12,
    }}>
      <Text style={{ color: bannerColor, fontSize: 14, fontFamily: Fonts.bold, lineHeight: 19 }}>
        {bannerText}
      </Text>
    </View>
  );

  // The standalone streak badge folded into the card: it lives here now.
  const header = (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
      <SectionLabel>{avatar.name}</SectionLabel>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        {asleep && (
          <Text style={{ color: Colors.iceSoft, fontFamily: Fonts.monoBold, fontSize: 11 }}>ZZ</Text>
        )}
        {moodInfo.streak > 0 && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }} accessible accessibilityLabel={`${moodInfo.streak} day streak`}>
            <Ionicons name="flame" size={13} color={Colors.primary} />
            <Text style={{ color: Colors.text, fontFamily: Fonts.monoBold, fontSize: 12 }}>{moodInfo.streak}</Text>
          </View>
        )}
        {onPress && <Ionicons name="chevron-forward" size={14} color={Colors.muted} />}
      </View>
    </View>
  );

  const card: ViewStyle = {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.xl,
    padding: 14,
    borderWidth: 1,
    borderColor: grewUp || unlocked ? Colors.primary : slipped ? Colors.danger : Colors.border,
  };

  const a11y = {
    accessibilityRole: 'button' as const,
    accessibilityLabel: `${avatar.name}, ${avatar.stageName}. ${avatar.moodLine} ${moodInfo.reason}`,
    accessibilityHint: 'Opens your companion',
  };

  if (variant === 'tile') {
    return (
      <TouchableOpacity activeOpacity={0.9} onPress={onPress} disabled={!onPress} style={[card, style]} {...a11y}>
        {header}
        <View onLayout={(e) => setTileWidth(Math.floor(e.nativeEvent.layout.width))}>
          {tileWidth > 0 && art(tileWidth)}
        </View>
        <Text style={{ color: Colors.text, fontSize: 20, fontFamily: Fonts.black, marginTop: 10 }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
          {avatar.stageName}
        </Text>
        <Text style={{ color: Colors.textSecondary, fontSize: 13, fontFamily: Fonts.regular, marginTop: 2, lineHeight: 17 }}>
          {avatar.moodLine}
        </Text>
        {chip}
        {progress}
        {banner}
      </TouchableOpacity>
    );
  }

  return (
    <TouchableOpacity activeOpacity={0.9} onPress={onPress} disabled={!onPress} style={[{ marginHorizontal: 16 }, card, style]} {...a11y}>
      {header}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        {art(132)}
        <View style={{ flex: 1 }}>
          <Text style={{ color: Colors.text, fontSize: 22, fontFamily: Fonts.black }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
            {avatar.stageName}
          </Text>
          <Text style={{ color: Colors.textSecondary, fontSize: 14, fontFamily: Fonts.regular, marginTop: 2, lineHeight: 19 }}>
            {avatar.moodLine}
          </Text>
          {chip}
        </View>
      </View>
      {progress}
      {banner}
    </TouchableOpacity>
  );
}
