import React from 'react';
import { Text, TextStyle } from 'react-native';
import { Colors, Fonts } from '../../constants/theme';

export function SectionLabel({ children, style }: { children: string; style?: TextStyle }) {
  return (
    // Night Track's data voice: small monospaced caps in a cool grey, so the
    // only orange on a card is the thing to act on.
    <Text style={[{ color: Colors.textSecondary, fontSize: 11, fontFamily: Fonts.monoBold, letterSpacing: 1 }, style]}>
      {children.toUpperCase()}
    </Text>
  );
}
