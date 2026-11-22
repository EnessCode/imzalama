import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { radii, spacing } from '../theme/theme';
import { getRiskScoreTheme } from '../utils/format';

interface RiskScorePillProps {
  score: number;
}

export function RiskScorePill({ score }: RiskScorePillProps) {
  const theme = getRiskScoreTheme(score);

  return (
    <View
      style={[
        styles.pill,
        {
          backgroundColor: theme.bg,
          borderColor: theme.border,
        },
      ]}
    >
      <View style={[styles.dot, { backgroundColor: theme.solid }]} />
      <Text style={[styles.scoreText, { color: theme.text }]}>
        {score}/100
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 1,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 99,
    marginRight: 6,
  },
  scoreText: {
    fontSize: 13,
    fontWeight: '700',
  },
});
