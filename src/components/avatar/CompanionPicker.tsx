import React from 'react';
import { Modal, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BorderRadius, Colors } from '../../constants/theme';
import { CHARACTERS, AvatarState } from '../../lib/avatar';
import { useAvatarStore } from '../../store/avatarStore';
import { CompanionArt } from './CompanionArt';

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
            <Text style={{ color: Colors.text, fontSize: 20, fontWeight: '900' }}>Choose your companion</Text>
            <TouchableOpacity onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close">
              <Ionicons name="close" size={24} color={Colors.muted} />
            </TouchableOpacity>
          </View>

          {/* Switching is free. Saying so is what makes anyone willing to try
              another line after they have grown something they like. */}
          <Text style={{ color: Colors.textSecondary, fontSize: 13, paddingHorizontal: 24, marginBottom: 16 }}>
            They all grow at the same rate — switching keeps every bit of your progress.
          </Text>

          <ScrollView contentContainerStyle={{ paddingHorizontal: 24, gap: 12 }}>
            {CHARACTERS.map((c) => {
              const selected = c.id === current;
              return (
                <TouchableOpacity
                  key={c.id}
                  onPress={() => { setCharacter(c.id); onClose(); }}
                  activeOpacity={0.85}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`${c.name}. ${c.tagline}`}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 14,
                    padding: 12,
                    borderRadius: BorderRadius.lg,
                    backgroundColor: selected ? Colors.primary + '1F' : Colors.surface2,
                    borderWidth: 1,
                    borderColor: selected ? Colors.primary : Colors.border,
                  }}
                >
                  <CompanionArt
                    character={c.id}
                    stage={avatar.stage}
                    mood={avatar.mood}
                    glow={avatar.glow}
                    size={72}
                    crack={avatar.stage.index === 0 ? avatar.progressToNext : 0}
                    // Three looping clips side by side is a lot of video for
                    // one sheet; previews are stills.
                    animate={false}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: Colors.text, fontSize: 16, fontWeight: '800' }}>{c.name}</Text>
                    <Text style={{ color: Colors.textSecondary, fontSize: 13, marginTop: 2 }}>{c.tagline}</Text>
                    <Text style={{ color: Colors.muted, fontSize: 12, marginTop: 4 }}>
                      Yours would be a {c.stageNames[avatar.stage.index]}
                    </Text>
                  </View>
                  {selected && <Ionicons name="checkmark-circle" size={22} color={Colors.primary} />}
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
