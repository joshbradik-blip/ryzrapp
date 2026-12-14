import React, { useState } from 'react';
import { Animated, Image, View, ViewStyle } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { Video, ResizeMode } from 'expo-av';
import { BorderRadius, Colors } from '../../constants/theme';
import { AvatarMood, AvatarStage, dimForGlow, expressionForMood } from '../../lib/avatar';
import type { AvatarCharacterId } from '../../lib/avatar';
import { avatarGearUrl, avatarImageUrl, avatarVideoUrl } from '../../lib/avatarMedia';
import { RyzrPet } from './RyzrPet';
import { CompanionTileBackground } from './CompanionTileBackground';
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
  /** Corner radius of the tile. Defaults to `BorderRadius.md`. */
  radius?: number;
  /** Earned milestone gear to draw on top (milestone ids). Never taken away,
   *  whatever the stage or mood. */
  gear?: readonly string[];
  style?: ViewStyle;
}

/**
 * The companion as the user sees it, resolving clip -> still -> procedural
 * pet exactly as `ExerciseHero` does for exercise demos.
 *
 * Everything renders inside a fixed moonlit alcove (`CompanionTileBackground`,
 * from companionTile.json). Looping clips cannot carry transparency reliably
 * across both platforms, so they bake that exact gradient in and the tile
 * draws the same one; the transparent stills and the procedural pet sit on
 * it too, so all three resolutions look like the same creature in the same
 * place rather than three different treatments. The tile is always square:
 * a clip is square, and a gradient stretched to another shape would no
 * longer match the one baked into it.
 */
export function CompanionArt({
  character, stage, mood, glow, size = 96, crack = 0, animate = true,
  radius = BorderRadius.md, style, gear = [],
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
  // Gear overlays are optional art: remember each one that 404s.
  const [failedGear, setFailedGear] = useState<ReadonlySet<string>>(new Set());
  const overlays = gear
    .filter((g) => g !== 'hatch')
    .map((g) => ({ g, url: avatarGearUrl(character, stage.id, g) }))
    .filter(({ url }) => url.startsWith('http') && !failedGear.has(url));
  // The 100-workout signature look carries a visible aura, drawn here so it
  // shows even before its overlay art exists.
  const aura = gear.includes('signature');

  const configured = imageUrl.startsWith('http');
  const imageOk = configured && failedImage !== key;
  // `moving` is false under Reduce Motion, which must stop the clip, not just
  // the breathing — a looping video is the larger motion of the two.
  const videoOk = configured && !!videoUrl && failedVideo !== key && moving && isFocused;

  const dim = dimForGlow(glow);

  return (
    <View
      style={[
        {
          width: size,
          height: size,
          borderRadius: radius,
          overflow: 'hidden',
          backgroundColor: Colors.companionTile,
        },
        style,
      ]}
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Your companion, ${stage.name}`}
    >
      <CompanionTileBackground />
      {aura && (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: size * 0.12, top: size * 0.12, width: size * 0.76, height: size * 0.76,
            borderRadius: size * 0.38,
            backgroundColor: Colors.primary,
            opacity: 0.16,
            shadowColor: Colors.primary,
            shadowOpacity: 0.9,
            shadowRadius: size * 0.12,
            shadowOffset: { width: 0, height: 0 },
          }}
        />
      )}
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

      {overlays.map(({ g, url }) => (
        <Image
          key={g}
          source={{ uri: url }}
          style={{ position: 'absolute', width: size, height: size }}
          resizeMode="contain"
          onError={() => setFailedGear((prev) => new Set(prev).add(url))}
        />
      ))}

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
