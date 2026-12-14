import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BorderRadius, Colors, Fonts } from '../../constants/theme';
import { AvatarCharacterId, AvatarMood, AvatarStage, CHARACTERS } from '../../lib/avatar';
import { CompanionArt } from './CompanionArt';

interface Props {
  selected: AvatarCharacterId;
  onSelect: (id: AvatarCharacterId) => void;
  /** The stage each option is shown at: the user's own, or a cub on the
   *  welcome screen so there is a creature to see rather than an egg. */
  stage: AvatarStage;
  mood?: AvatarMood;
  glow?: number;
  artSize?: number;
  /** Looping clips. Three at once is fine on one screen; off in the sheet. */
  animate?: boolean;
}

/**
 * The three companions as big, whole-card buttons: picture, name, one plain
 * line, and a clear tick on the chosen one. Sized for people who find small
 * targets hard: every card is far above 44pt, and text grows with the
 * phone's text-size setting (nothing here has a fixed height).
 */
export function CharacterChoices({
  selected, onSelect, stage, mood = 'content', glow = 1, artSize = 96, animate = true,
}: Props) {
  return (
    <View style={{ gap: 12 }} accessibilityRole="radiogroup">
      {CHARACTERS.map((c) => {
        const on = c.id === selected;
        return (
          <TouchableOpacity
            key={c.id}
            onPress={() => onSelect(c.id)}
            activeOpacity={0.85}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            accessibilityLabel={`${c.name}. ${c.tagline}`}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 14,
              padding: 12,
              borderRadius: BorderRadius.xl,
              backgroundColor: on ? Colors.primary + '1F' : Colors.surface,
              borderWidth: 2,
              borderColor: on ? Colors.primary : Colors.border,
            }}
          >
            <CompanionArt
              character={c.id}
              stage={stage}
              mood={mood}
              glow={glow}
              size={artSize}
              radius={BorderRadius.lg}
              animate={animate}
            />
            <View style={{ flex: 1 }}>
              <Text style={{ color: Colors.text, fontSize: 24, fontFamily: Fonts.black }}>{c.name}</Text>
              <Text style={{ color: Colors.textSecondary, fontSize: 16, fontFamily: Fonts.regular, marginTop: 4, lineHeight: 22 }}>
                {c.tagline}
              </Text>
            </View>
            <Ionicons
              name={on ? 'checkmark-circle' : 'ellipse-outline'}
              size={32}
              color={on ? Colors.primary : Colors.muted}
            />
          </TouchableOpacity>
        );
      })}
    </View>
  );
}
