import React, { useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BorderRadius, Colors, Fonts } from '../../constants/theme';
import { STAGES } from '../../lib/avatar';
import type { CompanionState } from '../../store/avatarStore';
import { CompanionArt } from './CompanionArt';
import { SectionLabel } from '../ui/SectionLabel';

interface Props {
  avatar: CompanionState;
  name: string;
  isPremium: boolean;
  onSwitch: () => void;
}

/**
 * The top of Profile: the companion as large as the screen allows, where it
 * is on the ladder, and the six stages ahead of it.
 *
 * The creature stands in for the old initials circle — it is the one thing
 * on this screen that is uniquely the user's, and it is earned rather than
 * typed in.
 */
export function ProfileHero({ avatar, name, isPremium, onSwitch }: Props) {
  const [artSize, setArtSize] = useState(0);
  const total = STAGES.length;
  const toNext = avatar.nextStageAt !== null ? avatar.nextStageAt - avatar.vitality : 0;

  return (
    <View style={{ marginHorizontal: 16, marginTop: 12, gap: 12 }}>
      <View style={{
        backgroundColor: Colors.surface,
        borderRadius: BorderRadius.xl + 4,
        borderWidth: 1,
        borderColor: Colors.border,
        padding: 12,
      }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10, paddingHorizontal: 4 }}>
          <Text style={{ color: Colors.textSecondary, fontFamily: Fonts.mono, fontSize: 12, letterSpacing: 1 }}>
            {`${avatar.name.toUpperCase()} · ${String(avatar.stage.index + 1).padStart(2, '0')}/${String(total).padStart(2, '0')}`}
          </Text>
          <TouchableOpacity
            onPress={onSwitch}
            accessibilityRole="button"
            accessibilityLabel={`${avatar.name}, ${avatar.stageName}. Change companion`}
            hitSlop={8}
            style={{
              minHeight: 36,
              paddingHorizontal: 14,
              borderRadius: 18,
              borderWidth: 1,
              borderColor: Colors.border,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <Ionicons name="swap-horizontal" size={14} color={Colors.text} />
            <Text style={{ color: Colors.text, fontFamily: Fonts.bold, fontSize: 13 }}>Switch</Text>
          </TouchableOpacity>
        </View>

        {/* Square, as large as the card: the tile must stay square to match
            the gradient baked into the clips. */}
        <TouchableOpacity
          activeOpacity={0.9}
          onPress={onSwitch}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          onLayout={(e) => setArtSize(Math.floor(e.nativeEvent.layout.width))}
        >
          {artSize > 0 && (
            <CompanionArt
              character={avatar.character.id}
              stage={avatar.stage}
              mood={avatar.mood}
              glow={avatar.glow}
              size={artSize}
              radius={BorderRadius.xl}
              crack={avatar.stage.index === 0 ? avatar.progressToNext : 0}
              gear={avatar.milestones.earned.map((m) => m.id)}
            />
          )}
        </TouchableOpacity>

        <View style={{ paddingHorizontal: 4, paddingTop: 12, paddingBottom: 4 }}>
          <Text style={{ color: Colors.text, fontFamily: Fonts.black, fontSize: 36, lineHeight: 40 }}>
            {avatar.stageName}
          </Text>
          <Text style={{ color: Colors.textSecondary, fontFamily: Fonts.mono, fontSize: 12, marginTop: 4 }}>
            {avatar.maxed || avatar.nextStageName === null
              ? `${avatar.vitality} VITALITY · FULLY GROWN`
              : `${avatar.vitality} VITALITY · ${toNext} TO ${avatar.nextStageName.toUpperCase()}`}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 }}>
            <Text style={{ color: Colors.text, fontFamily: Fonts.bold, fontSize: 15, flexShrink: 1 }} numberOfLines={2}>
              {name}
            </Text>
            {isPremium && (
              <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, backgroundColor: Colors.primary }}>
                <Text style={{ color: Colors.onPrimary, fontFamily: Fonts.monoBold, fontSize: 10, letterSpacing: 1 }}>PREMIUM</Text>
              </View>
            )}
          </View>
        </View>
      </View>

      {/* The ladder: done, here, still to come. */}
      <View style={{
        backgroundColor: Colors.surface,
        borderRadius: BorderRadius.lg + 4,
        borderWidth: 1,
        borderColor: Colors.border,
        padding: 14,
        gap: 10,
      }}>
        <SectionLabel>Evolution</SectionLabel>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {STAGES.map((s) => {
            const done = s.index < avatar.stage.index;
            const here = s.index === avatar.stage.index;
            const stageName = avatar.character.stageNames[s.index] ?? s.name;
            return (
              <View
                key={s.id}
                accessible
                accessibilityLabel={`${stageName}, ${done ? 'reached' : here ? 'current stage' : 'still to come'}`}
                style={{
                  flex: 1,
                  aspectRatio: 1,
                  borderRadius: 10,
                  overflow: 'hidden',
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: done ? Colors.surface3 : here ? Colors.surface3 : Colors.surface,
                  borderWidth: here ? 2 : 1,
                  borderStyle: done || here ? 'solid' : 'dashed',
                  borderColor: here ? Colors.primary : done ? Colors.surface3 : Colors.border,
                }}
              >
                {done && <Ionicons name="checkmark" size={18} color={Colors.success} />}
                {here && (
                  <Text style={{ color: Colors.flame, fontFamily: Fonts.monoBold, fontSize: 12 }}>
                    {String(s.index + 1).padStart(2, '0')}
                  </Text>
                )}
              </View>
            );
          })}
        </View>
      </View>
    </View>
  );
}
