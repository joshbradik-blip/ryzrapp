import React, { useEffect, useState } from 'react';
import { View, Text, ViewStyle } from 'react-native';
import { BorderRadius, Colors, Fonts } from '../../constants/theme';
import { SectionLabel } from '../ui/SectionLabel';
import { AvatarState } from '../../lib/avatar';
import { useAvatarStore } from '../../store/avatarStore';
import { CompanionArt } from './CompanionArt';

interface Props {
  avatar: AvatarState;
  /**
   * `row`: creature beside its text, full width (no wearable data).
   * `tile`: creature on top, text below, filling a bento cell beside the
   * readiness cells.
   */
  variant?: 'row' | 'tile';
  style?: ViewStyle;
}

/**
 * The companion's home on the Today tab: the creature, where it is on the
 * ladder, and what it currently thinks of you.
 *
 * Stage-ups are celebrated here rather than on a screen of their own. The
 * card already has the user's attention and the creature is right next to the
 * banner, so the moment lands without interrupting anyone mid-flow.
 */
export function AvatarCard({ avatar, variant = 'row', style }: Props) {
  const seenStage = useAvatarStore((s) => s.seenStage);
  const markStageSeen = useAvatarStore((s) => s.markStageSeen);

  // The banner is driven by local state, not by `stage.index > seenStage`
  // directly. Marking the stage seen is what stops it showing again on the
  // next launch, but it also makes that comparison false straight away — so
  // reading it directly would flash the banner for a single frame and then
  // tear it off screen before anyone could read it. Holding the celebrated
  // stage locally keeps it up for as long as the card is on screen, while
  // the persisted `seenStage` still limits it to once per stage.
  const [celebrating, setCelebrating] = useState<number | null>(null);

  useEffect(() => {
    if (avatar.stage.index > seenStage) {
      setCelebrating(avatar.stage.index);
      markStageSeen(avatar.stage.index);
    }
  }, [avatar.stage.index, seenStage, markStageSeen]);

  const grewUp = celebrating === avatar.stage.index;

  const asleep = avatar.mood === 'sleepy' || avatar.mood === 'cold';

  // The tile measures its own width so the creature can fill it: a bento
  // cell's width depends on the phone.
  const [tileWidth, setTileWidth] = useState(0);

  const art = (size: number) => (
    <CompanionArt
      character={avatar.character.id}
      stage={avatar.stage}
      mood={avatar.mood}
      glow={avatar.glow}
      size={size}
      radius={BorderRadius.lg}
      crack={avatar.stage.index === 0 ? avatar.progressToNext : 0}
    />
  );

  const progress = (
    <View style={{ marginTop: 8 }}>
      <View style={{ height: 6, borderRadius: 3, backgroundColor: Colors.surface3, overflow: 'hidden' }}>
        <View
          // A sliver of fill at 0 reads as "started", which is truer than an
          // empty bar for someone who has just opened the app.
          style={{ width: `${Math.max(3, avatar.progressToNext * 100)}%`, height: '100%', backgroundColor: Colors.primary }}
        />
      </View>
      <Text style={{ color: Colors.textSecondary, fontFamily: Fonts.mono, fontSize: 11, marginTop: 6 }}>
        {avatar.maxed || avatar.nextStageAt === null
          ? `${avatar.vitality} VITALITY · FULLY GROWN`
          : `${avatar.vitality} / ${avatar.nextStageAt} → ${(avatar.nextStageName ?? '').toUpperCase()}`}
      </Text>
    </View>
  );

  const banner = grewUp && (
    <View style={{
      marginTop: 12,
      backgroundColor: Colors.primary + '1F',
      borderRadius: 10,
      paddingVertical: 9,
      paddingHorizontal: 12,
    }}>
      <Text style={{ color: Colors.primary, fontSize: 13, fontFamily: Fonts.black }}>
        It grew into {avatar.stageName} 🔥
      </Text>
    </View>
  );

  const header = (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
      <SectionLabel>Companion</SectionLabel>
      {asleep && (
        <Text style={{ color: Colors.iceSoft, fontFamily: Fonts.monoBold, fontSize: 11 }}>ZZ</Text>
      )}
    </View>
  );

  const card: ViewStyle = {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.xl,
    padding: 14,
    borderWidth: 1,
    borderColor: grewUp ? Colors.primary : Colors.border,
  };

  if (variant === 'tile') {
    return (
      <View style={[card, style]}>
        {header}
        <View onLayout={(e) => setTileWidth(Math.floor(e.nativeEvent.layout.width))}>
          {tileWidth > 0 && art(tileWidth)}
        </View>
        <Text style={{ color: Colors.text, fontSize: 22, fontFamily: Fonts.black, marginTop: 10 }} numberOfLines={1}>
          {avatar.stageName}
        </Text>
        <Text style={{ color: Colors.textSecondary, fontSize: 13, fontFamily: Fonts.regular, marginTop: 2, lineHeight: 17 }}>
          {avatar.moodLine}
        </Text>
        {progress}
        {banner}
      </View>
    );
  }

  return (
    <View style={[{ marginHorizontal: 16 }, card, style]}>
      {header}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        {art(112)}
        <View style={{ flex: 1 }}>
          <Text style={{ color: Colors.text, fontSize: 22, fontFamily: Fonts.black }}>
            {avatar.stageName}
          </Text>
          <Text style={{ color: Colors.textSecondary, fontSize: 13, fontFamily: Fonts.regular, marginTop: 2, lineHeight: 17 }}>
            {avatar.moodLine}
          </Text>
          {progress}
        </View>
      </View>
      {banner}
    </View>
  );
}
