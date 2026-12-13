import React, { useId, useState } from 'react';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { Animated, Image, View, ViewStyle } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { Video, ResizeMode } from 'expo-av';
import { BorderRadius, Colors } from '../../constants/theme';
import { AvatarMood, AvatarStage, dimForGlow, expressionForMood } from '../../lib/avatar';
import type { AvatarCharacterId } from '../../lib/avatar';
import { avatarImageUrl, avatarVideoUrl } from '../../lib/avatarMedia';
import { RyzrPet } from './RyzrPet';
import { usePetMotion } from './usePetMotion';

interface Props {
  character: AvatarCharacterId;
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
 * The companion as the user sees it, resolving clip -> still -> procedural
 * pet exactly as `ExerciseHero` does for exercise demos.
 *
 * Everything renders inside a fixed `companionTile` alcove. Looping clips
 * cannot carry transparency reliably across both platforms, so they bake that
 * colour as their background and the tile matches it; the transparent stills
 * and the procedural pet sit on the same colour, so all three resolutions
 * look like the same creature in the same place rather than three different
 * treatments.
 */
export function CompanionArt({
  character, stage, mood, glow, size = 96, crack = 0, animate = true, style,
}: Props) {
  const { scale, moving } = usePetMotion(glow, animate);
  const isFocused = useIsFocused();
  const expression = expressionForMood(mood);

  const imageUrl = avatarImageUrl(character, stage.id, expression);
  const videoUrl = avatarVideoUrl(character, stage.id, expression);

  // Remember *which* asset failed, not merely that something did: a 404 on
  // this stage's `rest` still must not condemn its `fired` art to the
  // fallback too. Comparing against the current key also makes the retry
  // automatic when the character, stage or mood changes, with no effect and
  // no render-phase write.
  const key = `${character}-${stage.id}-${expression}`;
  const [failedImage, setFailedImage] = useState<string | null>(null);
  const [failedVideo, setFailedVideo] = useState<string | null>(null);

  const configured = imageUrl.startsWith('http');
  const imageOk = configured && failedImage !== key;
  // `moving` is false under Reduce Motion, which must stop the clip, not just
  // the breathing — a looping video is the larger motion of the two.
  const videoOk = configured && !!videoUrl && failedVideo !== key && moving && isFocused;

  const dim = dimForGlow(glow);
  // Unique per instance: SVG ids are document-global (see RyzrPet).
  const glowId = `companion-glow-${useId().replace(/:/g, '')}`;
  // Never fully off: even a cold creature needs light behind it to read
  // against the tile. Brighter when it is fired up.
  const glowOpacity = 0.4 + 0.3 * Math.max(0, Math.min(1, glow));

  return (
    <View
      style={[
        {
          width: size,
          height: size,
          borderRadius: BorderRadius.md,
          overflow: 'hidden',
          backgroundColor: Colors.companionTile,
          borderWidth: 1.5,
          borderColor: Colors.companionRim,
        },
        style,
      ]}
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Your companion, ${stage.name}`}
    >
      {/* Warm light behind the creature. A transparent still sits on top of
          it; an opaque clip covers it, which is fine because clips only play
          for the awake, brighter moods. */}
      <Svg
        pointerEvents="none"
        width={size}
        height={size}
        style={{ position: 'absolute', left: 0, top: 0 }}
      >
        <Defs>
          <RadialGradient id={glowId} cx="50%" cy="58%" r="50%">
            <Stop offset="0" stopColor={Colors.companionGlow} stopOpacity={glowOpacity} />
            <Stop offset="0.55" stopColor={Colors.companionGlow} stopOpacity={glowOpacity * 0.35} />
            <Stop offset="1" stopColor={Colors.companionGlow} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x={0} y={0} width={size} height={size} fill={`url(#${glowId})`} />
      </Svg>

      {/* The breathing scale belongs to the creature, not to the tile. On the
          tile it scaled the alcove's background and rounded corners too, so
          the box pulsed rather than the animal. A clip is excluded entirely:
          it carries its own motion, and scaling it on top reads as a wobble. */}
      <Animated.View
        style={{
          width: size,
          height: size,
          transform: videoOk ? [] : [{ scale }],
        }}
      >
        {/* The procedural pet is the floor of the stack: it shows when both
            the clip and the still are missing, and it fills the tile while a
            clip is still buffering. */}
        {!imageOk && (
          <RyzrPet
            stage={stage.index}
            mood={mood}
            glow={glow}
            size={size}
            crack={crack}
            animate={animate}
          />
        )}

        {imageOk && (
          <Image
            source={{ uri: imageUrl }}
            style={{ position: 'absolute', width: size, height: size }}
            resizeMode="contain"
            onError={() => setFailedImage(key)}
          />
        )}
      </Animated.View>

      {videoOk && (
        <Video
          source={{ uri: videoUrl! }}
          style={{ position: 'absolute', width: size, height: size }}
          resizeMode={ResizeMode.COVER}
          shouldPlay
          isLooping
          isMuted
          onError={() => setFailedVideo(key)}
        />
      )}

      {/* Three expressions cover five moods. The pairs that share one (happy
          and content, sleepy and cold) are separated by darkening alone,
          which is the one thing an overlay can do convincingly. Outside the
          breathing wrapper so it covers the tile evenly at every scale. */}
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
    </View>
  );
}
