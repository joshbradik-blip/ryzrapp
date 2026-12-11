import React, { useState } from 'react';
import { Animated, Image, View, ViewStyle } from 'react-native';
import { Colors } from '../../constants/theme';
import { AvatarMood, AvatarStage, expressionForMood } from '../../lib/avatar';
import { avatarImageUrl } from '../../lib/avatarMedia';
import { RyzrPet } from './RyzrPet';
import { usePetMotion } from './usePetMotion';

interface Props {
  stage: AvatarStage;
  mood: AvatarMood;
  glow: number;
  size?: number;
  /** 0..1 progress through the egg stage; only used by the procedural fallback. */
  crack?: number;
  animate?: boolean;
  style?: ViewStyle;
}

/**
 * The companion as the user sees it: generated art when it exists, the
 * procedural `RyzrPet` when it doesn't.
 *
 * Every one of the 18 images is optional. A missing or failed image falls
 * back per stage-and-expression, not all-or-nothing, so art can be uploaded
 * one stage at a time and the app is never broken mid-upload.
 */
export function CompanionArt({ stage, mood, glow, size = 96, crack = 0, animate = true, style }: Props) {
  const { scale } = usePetMotion(glow, animate);
  const expression = expressionForMood(mood);
  const uri = avatarImageUrl(stage.id, expression);

  // Remember *which* art failed, not merely that something did: a 404 on this
  // stage's `rest` image must not condemn its `fired` image to the fallback
  // too. Comparing against the current key also makes the retry automatic
  // when the stage or mood changes, with no effect and no render-phase write.
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const key = `${stage.id}-${expression}`;
  const failed = failedKey === key;

  if (failed || !uri.startsWith('http')) {
    return (
      <RyzrPet
        stage={stage.index}
        mood={mood}
        glow={glow}
        size={size}
        crack={crack}
        animate={animate}
        style={style}
      />
    );
  }

  // Three expressions cover five moods. The pairs that share one (happy and
  // content, sleepy and cold) are separated by darkening alone — which is the
  // one thing an overlay can do convincingly, unlike faking an expression.
  const dim = (1 - Math.max(0, Math.min(1, glow))) * 0.55;

  return (
    <Animated.View
      style={[{ width: size, height: size, transform: [{ scale }] }, style]}
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Your companion, ${stage.name}`}
    >
      <Image
        source={{ uri }}
        style={{ width: size, height: size }}
        resizeMode="contain"
        onError={() => setFailedKey(key)}
      />
      {dim > 0 && (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: 0, top: 0, right: 0, bottom: 0,
            backgroundColor: Colors.background,
            opacity: dim,
          }}
        />
      )}
    </Animated.View>
  );
}
