import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, View } from 'react-native';
import { Video, ResizeMode, AVPlaybackStatus } from 'expo-av';
import { Colors } from '../../constants/theme';

interface Props {
  /** The play-once clip (hatch or grow-up). */
  url: string;
  size: number;
  radius: number;
  /** Called once: when the clip ends, fails to load, or is skipped. */
  onDone: () => void;
}

/** Longest a clip may hold the card before it is given up on. */
const MAX_MS = 12000;

/**
 * Plays a stage-change clip once over the companion tile, then hands back.
 *
 * Every failure path ends the moment rather than leaving a blank tile: a
 * missing clip (they are uploaded one at a time), a slow network, Reduce
 * Motion. The card's stage-up banner carries the moment on its own then.
 */
export function CompanionMoment({ url, size, radius, onDone }: Props) {
  const done = useRef(false);
  const [ready, setReady] = useState(false);
  const finish = () => {
    if (done.current) return;
    done.current = true;
    onDone();
  };

  useEffect(() => {
    let alive = true;
    if (!url.startsWith('http')) finish();
    AccessibilityInfo.isReduceMotionEnabled()
      .then((on) => { if (alive && on) finish(); })
      .catch(() => {});
    const t = setTimeout(finish, MAX_MS);
    return () => { alive = false; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!url.startsWith('http')) return null;

  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute', left: 0, top: 0, width: size, height: size,
        borderRadius: radius, overflow: 'hidden',
        // Transparent until the first frame, so a missing clip never flashes.
        backgroundColor: ready ? Colors.companionTile : 'transparent',
      }}
    >
      <Video
        source={{ uri: url }}
        style={{ width: size, height: size, opacity: ready ? 1 : 0 }}
        resizeMode={ResizeMode.COVER}
        shouldPlay
        isMuted
        onReadyForDisplay={() => setReady(true)}
        onError={finish}
        onPlaybackStatusUpdate={(s: AVPlaybackStatus) => {
          if (s.isLoaded && s.didJustFinish) finish();
        }}
      />
    </View>
  );
}
