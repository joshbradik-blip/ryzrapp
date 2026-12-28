import React, { useState } from 'react';
import { View, TextInput, Text, TouchableOpacity, TextInputProps } from 'react-native';
import { Colors, Fonts } from '../../constants/theme';

interface InputProps extends TextInputProps {
  label?: string;
  error?: string;
  secureToggle?: boolean;
}

export function Input({ label, error, secureToggle, style, ...props }: InputProps) {
  const [secure, setSecure] = useState(secureToggle ?? false);

  return (
    <View style={{ marginBottom: 16 }}>
      {label && (
        <Text style={{ color: Colors.textSecondary, fontFamily: Fonts.bold, fontSize: 13, marginBottom: 6, letterSpacing: 0.5 }}>
          {label.toUpperCase()}
        </Text>
      )}
      <View style={{ position: 'relative' }}>
        <TextInput
          {...props}
          secureTextEntry={secure}
          placeholderTextColor={Colors.muted}
          style={[
            {
              backgroundColor: Colors.surface2,
              borderWidth: 1,
              borderColor: error ? Colors.danger : Colors.border,
              borderRadius: 12,
              paddingHorizontal: 16,
              paddingVertical: 14,
              color: Colors.text,
              fontFamily: Fonts.regular,
              fontSize: 17,
              paddingRight: secureToggle ? 68 : 16,
            },
            style,
          ]}
        />
        {secureToggle && (
          <TouchableOpacity
            onPress={() => setSecure((s) => !s)}
            accessibilityRole="button"
            accessibilityLabel={secure ? 'Show password' : 'Hide password'}
            style={{ position: 'absolute', right: 0, top: 0, bottom: 0, paddingHorizontal: 14, justifyContent: 'center' }}
          >
            <Text style={{ color: Colors.ice, fontFamily: Fonts.bold, fontSize: 14 }}>{secure ? 'Show' : 'Hide'}</Text>
          </TouchableOpacity>
        )}
      </View>
      {error && (
        <Text style={{ color: Colors.danger, fontFamily: Fonts.medium, fontSize: 14, marginTop: 4 }}>{error}</Text>
      )}
    </View>
  );
}
