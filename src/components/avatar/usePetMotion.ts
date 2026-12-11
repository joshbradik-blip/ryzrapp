import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing } from 'react-native';

/**
 * The companion's idle breathing, shared by the procedural `RyzrPet` and the
 * generated-art `CompanionArt` so both creatures move identically and both
 * respect Reduce Motion.
 *
 * A dim creature breathes slowly. The drop in pace carries as much of the
 * "it misses you" signal as the colour does, which is why `glow` sets the
 * period rather than just the tint.
 */
export function usePetMotion(glow: number, animate: boolean) {
  const breath = useRef(new Animated.Value(0)).current;
  const [reduceMotion, setReduceMotion] = useState(false);
  const moving = animate && !reduceMotion;

  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((on) => { if (alive) setReduceMotion(on); })
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener?.('reduceMotionChanged', setReduceMotion);
    return () => { alive = false; sub?.remove?.(); };
  }, []);

  useEffect(() => {
    if (!moving) {
      breath.setValue(0);
      return;
    }
    const period = 1500 + (1 - glow) * 2200;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(breath, { toValue: 1, duration: period, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(breath, { toValue: 0, duration: period, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [moving, glow, breath]);

  const scale = breath.interpolate({ inputRange: [0, 1], outputRange: [1, 1.035] });
  return { scale, moving };
}
