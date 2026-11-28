import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { deleteAnalysis, getAnalysisById } from '../../src/api/analyses';
import { ApiError } from '../../src/api/client';
import { ErrorBanner } from '../../src/components/ErrorBanner';
import { PrimaryButton } from '../../src/components/PrimaryButton';
import { RiskFindingCard } from '../../src/components/RiskFindingCard';
import { colors, radii, spacing } from '../../src/theme/theme';
import type { AnalysisDetailDto, RiskSeverity } from '../../src/types/api';
import {
  CONTRACT_TYPE_LABELS,
  SEVERITY_META,
  USER_ROLE_LABELS,
  formatTurkishDate,
  getRiskScoreTheme,
} from '../../src/utils/format';

const SEVERITY_ORDER: RiskSeverity[] = ['CRITICAL', 'WARNING', 'SAFE'];

const DEFAULT_DISCLAIMER =
  'Bu rapor yapay zeka destekli ön bilgilendirmedir; hukuki danışmanlık yerine geçmez.';

export default function AnalysisDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [analysis, setAnalysis] = useState<AnalysisDetailDto | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadAnalysis = useCallback(async () => {
    if (!id) {
      setError('Geçersiz analiz kimliği.');
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setError(null);
    try {
      const detail = await getAnalysisById(id);
      setAnalysis(detail);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Analiz raporu yüklenirken bir hata oluştu.');
      }
    } finally {
      setIsLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadAnalysis();
  }, [loadAnalysis]);

  const confirmDelete = () => {
    Alert.alert(
      'Analizi Sil',
      'Bu sözleşme analiz raporu kalıcı olarak silinecektir. Devam etmek istiyor musunuz?',
      [
        { text: 'Vazgeç', style: 'cancel' },
        {
          text: 'Sil',
          style: 'destructive',
          onPress: () => void handleDelete(),
        },
      ],
    );
  };

  const handleDelete = async () => {
    if (!id) return;
    setIsDeleting(true);
    setError(null);

    try {
      await deleteAnalysis(id);
      router.replace('/(tabs)');
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Analiz silinirken bir hata oluştu.');
      }
      setIsDeleting(false);
    }
  };

  const groupedFindings = useMemo(() => {
    if (!analysis) {
      return {
        CRITICAL: [],
        WARNING: [],
        SAFE: [],
      };
    }

    return {
      CRITICAL: analysis.findings.filter((f) => f.severity === 'CRITICAL'),
      WARNING: analysis.findings.filter((f) => f.severity === 'WARNING'),
      SAFE: analysis.findings.filter((f) => f.severity === 'SAFE'),
    };
  }, [analysis]);

  const scoreTheme = analysis ? getRiskScoreTheme(analysis.riskScore) : null;

  return (
    <View style={styles.safeArea}>
      <Stack.Screen
        options={{
          title: 'Analiz Raporu',
          headerRight: () =>
            analysis ? (
              <Pressable
                onPress={confirmDelete}
                disabled={isDeleting}
                hitSlop={10}
                accessibilityLabel="Analizi sil"
                style={styles.headerDeleteBtn}
              >
                <Ionicons
                  name="trash-outline"
                  size={21}
                  color={colors.criticalSolid}
                />
              </Pressable>
            ) : null,
        }}
      />

      {isLoading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={colors.navy} />
          <Text style={styles.loadingText}>Rapor yükleniyor...</Text>
        </View>
      ) : !analysis ? (
        <View style={styles.errorState}>
          <ErrorBanner message={error || 'Rapor bulunamadı.'} />
          <PrimaryButton
            title="Tekrar Dene"
            onPress={() => void loadAnalysis()}
          />
        </View>
      ) : (
        <View style={styles.flex}>
          <ScrollView contentContainerStyle={styles.scrollContent}>
            <ErrorBanner message={error} />

            {/* Risk Score Card */}
            <View
              style={[
                styles.scoreCard,
                scoreTheme && {
                  backgroundColor: scoreTheme.bg,
                  borderColor: scoreTheme.border,
                },
              ]}
            >
              <View style={styles.scoreHeaderRow}>
                <View style={styles.scoreTitleCol}>
                  <Text style={styles.contractTitle}>
                    {analysis.title || 'İsimsiz Sözleşme'}
                  </Text>
                  <Text style={styles.contractMeta}>
                    {CONTRACT_TYPE_LABELS[analysis.contractType]} •{' '}
                    {USER_ROLE_LABELS[analysis.userRole]} • {analysis.pageCount}{' '}
                    sayfa
                  </Text>
                  <Text style={styles.contractDate}>
                    {formatTurkishDate(analysis.createdAt)}
                  </Text>
                </View>

                {scoreTheme ? (
                  <View
                    style={[
                      styles.scoreCircle,
                      { borderColor: scoreTheme.solid },
                    ]}
                  >
                    <Text
                      style={[styles.scoreNumber, { color: scoreTheme.text }]}
                    >
                      {analysis.riskScore}
                    </Text>
                    <Text style={styles.scoreOutOf}>/100</Text>
                  </View>
                ) : null}
              </View>

              {scoreTheme ? (
                <View style={styles.scoreFooterRow}>
                  <View
                    style={[
                      styles.riskLevelBadge,
                      { backgroundColor: scoreTheme.solid },
                    ]}
                  >
                    <Text style={styles.riskLevelText}>{scoreTheme.label}</Text>
                  </View>
                  <View style={styles.severitySummaryRow}>
                    <Text style={styles.severityCountText}>
                      {groupedFindings.CRITICAL.length} Kritik
                    </Text>
                    <Text style={styles.severityCountDot}>•</Text>
                    <Text style={styles.severityCountText}>
                      {groupedFindings.WARNING.length} Uyarı
                    </Text>
                    <Text style={styles.severityCountDot}>•</Text>
                    <Text style={styles.severityCountText}>
                      {groupedFindings.SAFE.length} Güvenli
                    </Text>
                  </View>
                </View>
              ) : null}
            </View>

            {/* Executive Summary + Privacy Badge */}
            <View style={styles.summaryCard}>
              <Text style={styles.sectionTitle}>Yönetici Özeti</Text>
              <Text style={styles.summaryText}>{analysis.summary}</Text>

              <View style={styles.piiBadge}>
                <Ionicons
                  name="shield-checkmark"
                  size={16}
                  color={colors.infoText}
                />
                <Text style={styles.piiBadgeText}>
                  {analysis.maskedPiiCount} hassas bilgi maskelendi
                </Text>
              </View>
            </View>

            {/* Findings grouped by severity */}
            {SEVERITY_ORDER.map((severity) => {
              const items = groupedFindings[severity];
              if (items.length === 0) {
                return null;
              }
              const meta = SEVERITY_META[severity];

              return (
                <View key={severity} style={styles.groupSection}>
                  <View style={styles.groupHeader}>
                    <View
                      style={[
                        styles.groupDot,
                        { backgroundColor: meta.solid },
                      ]}
                    />
                    <Text style={styles.groupTitle}>
                      {meta.label} ({items.length})
                    </Text>
                  </View>

                  {items.map((finding) => (
                    <RiskFindingCard key={finding.id} finding={finding} />
                  ))}
                </View>
              );
            })}

            {analysis.findings.length === 0 ? (
              <View style={styles.emptyFindings}>
                <Text style={styles.emptyFindingsText}>
                  Bu sözleşme için kayıtlı risk bulgusu bulunmuyor.
                </Text>
              </View>
            ) : null}

            <PrimaryButton
              title="Bu Analizi Sil"
              variant="danger"
              onPress={confirmDelete}
              loading={isDeleting}
              style={styles.deleteButton}
            />
          </ScrollView>

          {/* Fixed Bottom Turkish Legal Disclaimer */}
          <View
            style={[
              styles.disclaimerBar,
              { paddingBottom: spacing.md + insets.bottom },
            ]}
          >
            <Ionicons
              name="information-circle-outline"
              size={18}
              color={colors.navy}
              style={styles.disclaimerIcon}
            />
            <Text style={styles.disclaimerText}>
              {analysis.disclaimer?.trim() || DEFAULT_DISCLAIMER}
            </Text>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  flex: {
    flex: 1,
  },
  headerDeleteBtn: {
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xxl,
  },
  loadingText: {
    marginTop: spacing.md,
    fontSize: 14,
    color: colors.textSecondary,
  },
  errorState: {
    padding: spacing.xl,
  },
  scrollContent: {
    padding: spacing.xl,
    paddingBottom: spacing.xxl,
  },
  scoreCard: {
    borderRadius: radii.lg,
    borderWidth: 1,
    padding: spacing.xl,
    marginBottom: spacing.lg,
  },
  scoreHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  scoreTitleCol: {
    flex: 1,
  },
  contractTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.textPrimary,
    lineHeight: 24,
  },
  contractMeta: {
    marginTop: 4,
    fontSize: 13,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  contractDate: {
    marginTop: 2,
    fontSize: 12,
    color: colors.textMuted,
  },
  scoreCircle: {
    width: 74,
    height: 74,
    borderRadius: 99,
    borderWidth: 4,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scoreNumber: {
    fontSize: 24,
    fontWeight: '800',
    lineHeight: 26,
  },
  scoreOutOf: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.textMuted,
  },
  scoreFooterRow: {
    marginTop: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  riskLevelBadge: {
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 4,
  },
  riskLevelText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.white,
  },
  severitySummaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  severityCountText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  severityCountDot: {
    fontSize: 12,
    color: colors.textMuted,
  },
  summaryCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.xl,
    marginBottom: spacing.xl,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.navy,
    marginBottom: spacing.sm,
  },
  summaryText: {
    fontSize: 14.5,
    lineHeight: 22,
    color: colors.textPrimary,
  },
  piiBadge: {
    marginTop: spacing.lg,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.infoBg,
    borderWidth: 1,
    borderColor: colors.infoBorder,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    gap: 6,
  },
  piiBadgeText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: colors.infoText,
  },
  groupSection: {
    marginBottom: spacing.lg,
  },
  groupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.md,
    gap: spacing.sm,
  },
  groupDot: {
    width: 10,
    height: 10,
    borderRadius: 99,
  },
  groupTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.textPrimary,
    letterSpacing: 0.4,
  },
  emptyFindings: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.xl,
    alignItems: 'center',
    marginBottom: spacing.lg,
  },
  emptyFindingsText: {
    fontSize: 14,
    color: colors.textSecondary,
  },
  deleteButton: {
    marginTop: spacing.sm,
  },
  disclaimerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.borderStrong,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  disclaimerIcon: {
    marginRight: spacing.sm,
  },
  disclaimerText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
    color: colors.textSecondary,
    fontWeight: '500',
  },
});
