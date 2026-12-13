import React, { useId } from 'react';
import { StyleSheet } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { CompanionTile } from '../../constants/theme';

/**
 * The companion's moonlit alcove: a cool radial spotlight from above.
 *
 * Fills its parent. Drawn as SVG in bounding-box units so it is the same
 * gradient at 84px and at 220px, and the same gradient that
 * scripts/rebake-avatar-clips.py bakes into every clip (both read
 * companionTile.json) — so a clip fading in over a still shows no seam.
 *
 * The gradient id is per instance, for the same reason as `RyzrPet`'s: SVG
 * ids are document-global, and a shared id makes every tile resolve to
 * whichever mounted first.
 */
export function CompanionTileBackground() {
  const id = `ctile${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  return (
    <Svg
      style={StyleSheet.absoluteFill}
      width="100%"
      height="100%"
      viewBox="0 0 1 1"
      preserveAspectRatio="none"
      pointerEvents="none"
    >
      <Defs>
        <RadialGradient
          id={id}
          cx={CompanionTile.cx}
          cy={CompanionTile.cy}
          r={CompanionTile.r}
          fx={CompanionTile.cx}
          fy={CompanionTile.cy}
          gradientUnits="userSpaceOnUse"
        >
          {CompanionTile.stops.map((s) => (
            <Stop key={s.offset} offset={s.offset} stopColor={s.color} stopOpacity={1} />
          ))}
        </RadialGradient>
      </Defs>
      <Rect x={0} y={0} width={1} height={1} fill={`url(#${id})`} />
    </Svg>
  );
}
