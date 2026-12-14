import React from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { Colors } from '../../constants/theme';

export type TabName = 'Today' | 'Progress' | 'Nutrition' | 'Store' | 'Profile';

/**
 * RYZR's own tab glyphs, replacing stock Ionicons. Same 2px geometric stroke
 * for every tab; the focused one turns bright and gains a single ember mark,
 * so the bar has one warm point rather than five orange shapes.
 */
export function TabIcon({ name, focused, size = 26 }: { name: TabName; focused: boolean; size?: number }) {
  const stroke = focused ? Colors.text : Colors.muted;
  const mark = focused ? Colors.primary : 'none';
  const common = { fill: 'none', stroke, strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };

  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {name === 'Today' && (
        <>
          <Rect x={3.5} y={3.5} width={17} height={17} rx={5} {...common} />
          <Circle cx={12} cy={12} r={3} fill={focused ? Colors.primary : 'none'} stroke={focused ? 'none' : stroke} strokeWidth={2} />
        </>
      )}
      {name === 'Progress' && (
        <>
          <Path d="M3 18 9 9l4 5 8-10" {...common} />
          <Circle cx={21} cy={4} r={2.2} fill={mark} stroke="none" />
        </>
      )}
      {name === 'Nutrition' && (
        <>
          <Circle cx={12} cy={12} r={8.5} {...common} />
          <Path d="M12 3.5v17M3.5 12h17" {...common} />
          <Circle cx={12} cy={12} r={2.4} fill={mark} stroke="none" />
        </>
      )}
      {name === 'Store' && (
        <>
          <Path d="M4 7h16v13H4zM8 7V4h8v3" {...common} />
          <Path d="M10 12h4" {...common} stroke={focused ? Colors.primary : stroke} />
        </>
      )}
      {name === 'Profile' && (
        <>
          <Circle cx={12} cy={9} r={4} {...common} />
          <Path d="M4.5 20.5a7.5 7.5 0 0 1 15 0" {...common} />
          <Circle cx={18.5} cy={5} r={2.5} fill={mark} stroke="none" />
        </>
      )}
    </Svg>
  );
}
