import React from 'react';
import { Text, View } from 'react-native';
import { BorderRadius, Colors, Fonts } from '../../constants/theme';
import { SectionLabel } from '../ui/SectionLabel';
import { AvatarCard } from '../avatar/AvatarCard';
import type { CompanionState } from '../../store/avatarStore';
import type { ReadinessResult } from '../../lib/readiness';
import { ReadinessGauge } from './ReadinessGauge';

const LEVEL_META = {
  high: { color: Colors.success, word: 'Primed' },
  moderate: { color: Colors.warning, word: 'Steady' },
  low: { color: Colors.danger, word: 'Run down' },
} as const;

const cell = {
  backgroundColor: Colors.surface,
  borderRadius: BorderRadius.xl,
  borderWidth: 1,
  borderColor: Colors.border,
  padding: 14,
} as const;

interface Props {
  avatar: CompanionState;
  readiness: ReadinessResult | null;
  isPremium: boolean;
  /** Opens the avatar sheet. */
  onOpenCompanion: () => void;
}

/**
 * The top of Today: the companion, and how ready the body is to train.
 *
 * With wearable data it is a bento — the companion tile on the left, the
 * readiness gauge and its factors stacked on the right. Without, the
 * companion takes the full width on its own.
 */
export function TodayBento({ avatar, readiness, isPremium, onOpenCompanion }: Props) {
  if (!readiness) return <AvatarCard avatar={avatar} onPress={onOpenCompanion} style={{ marginTop: 16 }} />;

  const meta = LEVEL_META[readiness.level];

  return (
    <View style={{ marginHorizontal: 16, marginTop: 16 }}>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <AvatarCard avatar={avatar} variant="tile" onPress={onOpenCompanion} style={{ flex: 1 }} />

        <View style={{ flex: 1, gap: 12 }}>
          <View style={[cell, { alignItems: 'center' }]}>
            <SectionLabel style={{ alignSelf: 'flex-start', marginBottom: 6 }}>Readiness</SectionLabel>
            <ReadinessGauge score={readiness.score} color={meta.color} />
            <Text style={{ color: meta.color, fontFamily: Fonts.bold, fontSize: 14, marginTop: 4 }}>
              {meta.word}
            </Text>
          </View>

          <View style={[cell, { flex: 1, gap: 10, justifyContent: 'center' }]}>
            {readiness.factors.map((f) => (
              <View key={f.metric}>
                <Text style={{ color: Colors.textSecondary, fontFamily: Fonts.mono, fontSize: 11 }}>
                  {f.label.toUpperCase()}
                </Text>
                <Text
                  style={{ color: f.positive ? Colors.text : Colors.warning, fontFamily: Fonts.bold, fontSize: 13, lineHeight: 17 }}
                  numberOfLines={2}
                >
                  {f.detail}
                </Text>
              </View>
            ))}
          </View>
        </View>
      </View>

      <Text style={{ color: Colors.muted, fontFamily: Fonts.regular, fontSize: 11, marginTop: 8, lineHeight: 15 }}>
        {isPremium
          ? 'Your AI coach adjusts today\'s plan and challenges to your readiness.'
          : 'Premium: your AI coach adapts workouts to your recovery.'}
      </Text>
    </View>
  );
}
