import React from 'react';
import { Image, View } from 'react-native';
import { Colors } from '../../constants/theme';

/** Coach Ryz's face in a circle, cropped from the welcome-screen photo. The
 *  ring lights up while he is talking. */
export function CoachRyzPortrait({ size, talking = false }: { size: number; talking?: boolean }) {
  // The photo is 564x751 with his face centred about 276px across and 150px
  // down. At this width the face fills the circle.
  const inner = size - 6;
  const width = inner * 1.8;
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        borderWidth: 3,
        borderColor: talking ? Colors.primary : Colors.border,
        backgroundColor: Colors.surface2,
        overflow: 'hidden',
      }}
    >
      <Image
        source={require('../../../assets/coach-ryz.jpg')}
        style={{ position: 'absolute', width, height: width * (751 / 564), left: inner / 2 - width * (276 / 564), top: 0 }}
        accessibilityRole="image"
        accessibilityLabel="Coach Ryz"
      />
    </View>
  );
}
