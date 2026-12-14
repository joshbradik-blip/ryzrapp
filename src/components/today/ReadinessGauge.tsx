import React from 'react';
import Svg, { Path } from 'react-native-svg';
import { Text, View } from 'react-native';
import { Colors, Fonts } from '../../constants/theme';

const R = 50;
const ARC = Math.PI * R;

/** A half-ring gauge for a 0–100 score. */
export function ReadinessGauge({ score, color, width = 120 }: { score: number; color: string; width?: number }) {
  const f = Math.max(0, Math.min(100, score)) / 100;
  const height = width * 0.55;
  return (
    <View
      style={{ width, height, alignItems: 'center', justifyContent: 'flex-end' }}
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Readiness ${score} out of 100`}
    >
      <Svg width={width} height={height} viewBox="0 0 120 66" style={{ position: 'absolute', top: 0, left: 0 }}>
        <Path d="M10 60a50 50 0 0 1 100 0" fill="none" stroke={Colors.surface3} strokeWidth={10} strokeLinecap="round" />
        {f > 0 && (
          <Path
            d="M10 60a50 50 0 0 1 100 0"
            fill="none"
            stroke={color}
            strokeWidth={10}
            strokeLinecap="round"
            strokeDasharray={`${ARC * f} ${ARC}`}
          />
        )}
      </Svg>
      <Text style={{ color: Colors.text, fontFamily: Fonts.black, fontSize: width * 0.25, lineHeight: width * 0.28 }}>
        {score}
      </Text>
    </View>
  );
}
