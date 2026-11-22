import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, radii, spacing } from '../theme/theme';

interface ErrorBannerProps {
  message: string | null;
}

export function ErrorBanner({ message }: ErrorBannerProps) {
  if (!message) {
    return null;
  }

  return (
    <View style={styles.container} accessibilityRole="alert">
      <Ionicons
        name="alert-circle"
        size={20}
        color={colors.criticalSolid}
        style={styles.icon}
      />
      <Text style={styles.text}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: colors.criticalBg,
    borderWidth: 1,
    borderColor: colors.criticalBorder,
    borderRadius: radii.md,
    padding: spacing.md,
    marginBottom: spacing.lg,
  },
  icon: {
    marginRight: spacing.sm,
    marginTop: 1,
  },
  text: {
    flex: 1,
    color: colors.criticalText,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '500',
  },
});
