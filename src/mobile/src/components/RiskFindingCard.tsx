import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { RiskFindingDto } from '../types/api';
import { colors, radii, spacing } from '../theme/theme';
import { SEVERITY_META } from '../utils/format';

interface RiskFindingCardProps {
  finding: RiskFindingDto;
}

export function RiskFindingCard({ finding }: RiskFindingCardProps) {
  const meta = SEVERITY_META[finding.severity];

  return (
    <View style={[styles.card, { borderLeftColor: meta.solid }]}>
      <View style={styles.headerRow}>
        <View
          style={[
            styles.severityBadge,
            {
              backgroundColor: meta.bg,
              borderColor: meta.border,
            },
          ]}
        >
          <Text style={[styles.severityText, { color: meta.text }]}>
            {meta.label}
          </Text>
        </View>
        <Text style={styles.category} numberOfLines={1}>
          {finding.category}
        </Text>
      </View>

      <Text style={styles.title}>{finding.title}</Text>

      {Boolean(finding.quotedClause?.trim()) && (
        <View style={styles.quoteBox}>
          <Text style={styles.quoteLabel}>İlgili Sözleşme Maddesi</Text>
          <Text style={styles.quoteText}>“{finding.quotedClause.trim()}”</Text>
        </View>
      )}

      <Text style={styles.explanation}>{finding.explanation}</Text>

      {Boolean(finding.suggestedAction?.trim()) && (
        <View style={styles.actionBox}>
          <View style={styles.actionHeader}>
            <Ionicons
              name="bulb-outline"
              size={16}
              color={colors.navy}
              style={styles.actionIcon}
            />
            <Text style={styles.actionLabel}>Önerilen Aksiyon</Text>
          </View>
          <Text style={styles.actionText}>
            {finding.suggestedAction?.trim()}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderLeftWidth: 4,
    padding: spacing.lg,
    marginBottom: spacing.md,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
    gap: spacing.sm,
  },
  severityBadge: {
    borderWidth: 1,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 3,
  },
  severityText: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  category: {
    flex: 1,
    textAlign: 'right',
    fontSize: 12,
    fontWeight: '600',
    color: colors.textMuted,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: spacing.md,
    lineHeight: 22,
  },
  quoteBox: {
    backgroundColor: colors.surfaceMuted,
    borderLeftWidth: 3,
    borderLeftColor: colors.borderStrong,
    borderRadius: radii.sm,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  quoteLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginBottom: 4,
  },
  quoteText: {
    fontSize: 13,
    lineHeight: 19,
    color: colors.textSecondary,
    fontStyle: 'italic',
  },
  explanation: {
    fontSize: 14,
    lineHeight: 21,
    color: colors.textPrimary,
  },
  actionBox: {
    marginTop: spacing.md,
    backgroundColor: colors.accentSoft,
    borderRadius: radii.sm,
    padding: spacing.md,
  },
  actionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  actionIcon: {
    marginRight: 6,
  },
  actionLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.navy,
  },
  actionText: {
    fontSize: 13.5,
    lineHeight: 20,
    color: colors.navyLight,
  },
});
