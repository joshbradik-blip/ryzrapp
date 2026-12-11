import React, { useEffect, useState } from 'react';
import { View, Text, ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors, Gradients } from '../../constants/theme';
import { SectionLabel } from '../ui/SectionLabel';
import { AvatarState, STAGES } from '../../lib/avatar';
import { useAvatarStore } from '../../store/avatarStore';
import { CompanionArt } from './CompanionArt';

interface Props {
  avatar: AvatarState;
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
export function AvatarCard({ avatar, style }: Props) {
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

  const toNext = avatar.nextStageAt !== null ? avatar.nextStageAt - avatar.vitality : 0;

  return (
    <View
      style={[{
        marginHorizontal: 24,
        marginTop: 16,
        backgroundColor: Colors.surface,
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: grewUp ? Colors.primary : Colors.border,
      }, style]}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
        <SectionLabel>Your Companion</SectionLabel>
        <Text style={{ color: Colors.muted, fontSize: 12, fontWeight: '700' }}>
          {avatar.vitality} vitality
        </Text>
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <CompanionArt
          stage={avatar.stage}
          mood={avatar.mood}
          glow={avatar.glow}
          size={84}
          crack={avatar.stage.index === 0 ? avatar.progressToNext : 0}
        />

        <View style={{ flex: 1 }}>
          <Text style={{ color: Colors.text, fontSize: 17, fontWeight: '900' }}>
            {avatar.stage.name}
          </Text>
          <Text style={{ color: Colors.textSecondary, fontSize: 13, marginTop: 2 }}>
            {avatar.moodLine}
          </Text>

          {/* Progress to the next stage. */}
          <View style={{ marginTop: 10 }}>
            <View style={{ height: 6, borderRadius: 3, backgroundColor: Colors.surface3, overflow: 'hidden' }}>
              <LinearGradient
                colors={Gradients.primary}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                // A sliver of fill at 0 reads as "started", which is truer
                // than an empty bar for someone who has just opened the app.
                style={{ width: `${Math.max(3, avatar.progressToNext * 100)}%`, height: '100%' }}
              />
            </View>
            <Text style={{ color: Colors.muted, fontSize: 11, marginTop: 5 }}>
              {avatar.maxed
                ? 'Fully grown — keep the fire lit'
                : `${toNext} more to ${nextStageName(avatar)}`}
            </Text>
          </View>
        </View>
      </View>

      {grewUp && (
        <View style={{
          marginTop: 14,
          backgroundColor: Colors.primary + '1F',
          borderRadius: 10,
          paddingVertical: 9,
          paddingHorizontal: 12,
        }}>
          <Text style={{ color: Colors.primary, fontSize: 13, fontWeight: '800' }}>
            It grew into {avatar.stage.name} 🔥
          </Text>
        </View>
      )}
    </View>
  );
}

function nextStageName(avatar: AvatarState): string {
  return STAGES[avatar.stage.index + 1]?.name ?? '';
}
