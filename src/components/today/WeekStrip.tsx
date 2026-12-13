import React, { useMemo } from 'react';
import { Text, View } from 'react-native';
import { BorderRadius, Colors, Fonts } from '../../constants/theme';

const DAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

interface Props {
  /** ISO start times of logged sessions (any range; only this week is read). */
  sessionStarts: string[];
  thisWeek: number;
  planned: number;
  longestStreak: number;
  totalSessions: number;
}

/**
 * This week, Monday first (matching `thisWeekSessions` in historyStore): a
 * filled block per day trained, today outlined in ember until it is.
 */
export function WeekStrip({ sessionStarts, thisWeek, planned, longestStreak, totalSessions }: Props) {
  const { trained, todayIdx } = useMemo(() => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const todayIdx = (start.getDay() + 6) % 7;
    start.setDate(start.getDate() - todayIdx);
    const trained = new Set<number>();
    for (const iso of sessionStarts) {
      const t = new Date(iso);
      const diff = Math.floor((t.getTime() - start.getTime()) / 86_400_000);
      if (diff >= 0 && diff < 7) trained.add(diff);
    }
    return { trained, todayIdx };
  }, [sessionStarts]);

  return (
    <View style={{ marginHorizontal: 16, marginTop: 16 }}>
      <View
        style={{
          flexDirection: 'row',
          gap: 6,
          backgroundColor: Colors.surface,
          borderRadius: BorderRadius.lg + 4,
          borderWidth: 1,
          borderColor: Colors.border,
          padding: 12,
        }}
        accessible
        accessibilityLabel={`${thisWeek} of ${planned} workouts this week`}
      >
        {DAYS.map((d, i) => {
          const done = trained.has(i);
          const isToday = i === todayIdx;
          const future = i > todayIdx;
          return (
            <View key={i} style={{ flex: 1, alignItems: 'center', gap: 6 }}>
              <View
                style={{
                  alignSelf: 'stretch',
                  height: 26,
                  borderRadius: 6,
                  backgroundColor: done ? Colors.primary : future ? Colors.surface2 : Colors.surface3,
                  borderWidth: isToday && !done ? 2 : 0,
                  borderStyle: 'dashed',
                  borderColor: Colors.primary,
                }}
              />
              <Text style={{ color: isToday ? Colors.flame : Colors.textSecondary, fontFamily: isToday ? Fonts.monoBold : Fonts.mono, fontSize: 11 }}>
                {d}
              </Text>
            </View>
          );
        })}
      </View>
      <Text style={{ color: Colors.textSecondary, fontFamily: Fonts.mono, fontSize: 12, marginTop: 8, marginLeft: 4 }}>
        {`${thisWeek}/${planned} THIS WEEK · BEST STREAK ${longestStreak} · ${totalSessions} SESSIONS`}
      </Text>
    </View>
  );
}
