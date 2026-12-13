import React from 'react';
import { Modal, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BorderRadius, Colors, Fonts } from '../../constants/theme';
import { AvatarState } from '../../lib/avatar';
import { useAvatarStore } from '../../store/avatarStore';
import { CharacterChoices } from './CharacterChoices';

interface Props {
  visible: boolean;
  onClose: () => void;
  avatar: AvatarState;
}

/**
 * Pick one of the three lines.
 *
 * Each option previews the user's *current* stage rather than a generic
 * promo image, so the choice is "what does the thing I have already grown
 * look like as a Brawler" — which is the question someone with 300 vitality
 * is actually asking.
 */
export function CompanionPicker({ visible, onClose, avatar }: Props) {
  const current = useAvatarStore((s) => s.character);
  const setCharacter = useAvatarStore((s) => s.setCharacter);

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: '#000000CC', justifyContent: 'flex-end' }}>
        <View style={{
          backgroundColor: Colors.surface,
          borderTopLeftRadius: BorderRadius.xl,
          borderTopRightRadius: BorderRadius.xl,
          paddingTop: 20,
          paddingBottom: 36,
          maxHeight: '85%',
        }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 24, marginBottom: 4 }}>
            <Text style={{ color: Colors.text, fontSize: 24, fontFamily: Fonts.black, flex: 1 }}>Choose your buddy</Text>
            <TouchableOpacity onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close">
              <Ionicons name="close" size={30} color={Colors.textSecondary} />
            </TouchableOpacity>
          </View>

          {/* Switching is free. Saying so is what makes anyone willing to try
              another line after they have grown something they like. */}
          <Text style={{ color: Colors.textSecondary, fontSize: 16, fontFamily: Fonts.regular, lineHeight: 22, paddingHorizontal: 24, marginBottom: 16 }}>
            They all grow the same way. Switching keeps all of your progress.
          </Text>

          <ScrollView contentContainerStyle={{ paddingHorizontal: 24 }}>
            <CharacterChoices
              selected={current}
              onSelect={(id) => { setCharacter(id); onClose(); }}
              stage={avatar.stage}
              mood={avatar.mood}
              glow={avatar.glow}
              artSize={84}
              // Three looping clips side by side is a lot of video for one
              // sheet that is mostly glanced at; previews are stills.
              animate={false}
            />
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
