import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { getAnalyses } from '../../src/api/analyses';
import { ApiError } from '../../src/api/client';
import { ErrorBanner } from '../../src/components/ErrorBanner';
import { PrimaryButton } from '../../src/components/PrimaryButton';
import { RiskScorePill } from '../../src/components/RiskScorePill';
import { useAuth } from '../../src/context/AuthContext';
import { colors, radii, spacing } from '../../src/theme/theme';
import type { AnalysisSummaryDto } from '../../src/types/api';
import {
  CONTRACT_TYPE_LABELS,
  USER_ROLE_LABELS,
  formatTurkishDate,
} from '../../src/utils/format';

export default function DashboardScreen() {
  const router = useRouter();
  const { user, refreshProfile } = useAuth();
  const remainingCredits = user?.remainingCredits ?? 0;
  const hasNoCredits = remainingCredits <= 0;

  const [analyses, setAnalyses] = useState<AnalysisSummaryDto[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(
    async (refresh = false) => {
      if (refresh) {
        setIsRefreshing(true);
      } else {
        setIsLoading(true);
      }
      setError(null);

      try {
        const [analysesRes] = await Promise.all([
          getAnalyses(1, 20),
          refresh ? refreshProfile().catch(() => undefined) : Promise.resolve(),
        ]);
        setAnalyses(analysesRes.items);
      } catch (err) {
        if (err instanceof ApiError) {
          setError(err.message);
        } else {
          setError('Analiz geçmişi yüklenirken bir hata oluştu.');
        }
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [refreshProfile],
  );

  useFocusEffect(
    useCallback(() => {
      void loadDashboard(false);
    }, [loadDashboard]),
  );

  const renderAnalysisItem = ({ item }: { item: AnalysisSummaryDto }) => (
    <Pressable
      onPress={() => router.push(`/analyses/${item.id}`)}
      style={({ pressed }) => [styles.itemCard, pressed && styles.itemPressed]}
    >
      <View style={styles.itemTopRow}>
        <Text style={styles.itemTitle} numberOfLines={1}>
          {item.title || 'İsimsiz Sözleşme'}
        </Text>
        <RiskScorePill score={item.riskScore} />
      </View>

      <View style={styles.itemMetaRow}>
        <View style={styles.typeBadge}>
          <Text style={styles.typeBadgeText}>
            {CONTRACT_TYPE_LABELS[item.contractType]}
          </Text>
        </View>
        <Text style={styles.roleText}>
          {USER_ROLE_LABELS[item.userRole]}
        </Text>
        <Text style={styles.metaDot}>•</Text>
        <Text style={styles.dateText}>{formatTurkishDate(item.createdAt)}</Text>
      </View>
    </Pressable>
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header}>
        <View>
          <Text style={styles.brandTitle}>İmzalama</Text>
          <Text style={styles.subtitle}>Sözleşme Risk Analizi</Text>
        </View>
        <View style={styles.creditBadge}>
          <Ionicons name="sparkles" size={14} color={colors.navy} />
          <Text style={styles.creditBadgeText}>
            Kalan Analiz Hakkı: {remainingCredits}
          </Text>
        </View>
      </View>

      <FlatList
        data={analyses}
        keyExtractor={(item) => item.id}
        renderItem={renderAnalysisItem}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => void loadDashboard(true)}
            tintColor={colors.navy}
          />
        }
        ListHeaderComponent={
          <View>
            <View style={styles.heroCard}>
              <Text style={styles.heroTitle}>
                İmzalamadan önce riskleri keşfedin
              </Text>
              <Text style={styles.heroSubtitle}>
                Kira, iş veya genel sözleşmenizin PDF dosyasını ya da fotoğrafını
                yükleyin; kritik maddeleri saniyeler içinde özetleyelim.
              </Text>
              <PrimaryButton
                title="Yeni Sözleşme Analiz Et"
                onPress={() => router.push('/(tabs)/new')}
                disabled={hasNoCredits}
                style={styles.ctaButton}
              />
              {hasNoCredits ? (
                <View style={styles.noCreditsNotice}>
                  <Ionicons
                    name="information-circle-outline"
                    size={16}
                    color={colors.warningBorder}
                  />
                  <Text style={styles.noCreditsNoticeText}>
                    Ücretsiz analiz hakkınız tükendi.
                  </Text>
                </View>
              ) : null}
            </View>

            <ErrorBanner message={error} />

            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Son Analizlerim</Text>
              {analyses.length > 0 ? (
                <Text style={styles.sectionCount}>{analyses.length} kayıt</Text>
              ) : null}
            </View>
          </View>
        }
        ListEmptyComponent={
          isLoading ? (
            <View style={styles.centerBox}>
              <ActivityIndicator size="large" color={colors.navy} />
              <Text style={styles.loadingText}>Analizler yükleniyor...</Text>
            </View>
          ) : (
            <View style={styles.emptyCard}>
              <Ionicons
                name="document-outline"
                size={36}
                color={colors.textMuted}
              />
              <Text style={styles.emptyTitle}>Henüz analiz yapılmadı</Text>
              <Text style={styles.emptyText}>
                İlk sözleşmenizi yükleyerek hukuki risk raporunuzu hemen
                oluşturabilirsiniz.
              </Text>
            </View>
          )
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.lg,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: spacing.sm,
  },
  brandTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: colors.navy,
  },
  subtitle: {
    fontSize: 12.5,
    color: colors.textSecondary,
    marginTop: 1,
  },
  creditBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.accentSoft,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    gap: 5,
  },
  creditBadgeText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: colors.navy,
  },
  listContent: {
    padding: spacing.xl,
    paddingBottom: spacing.xxl * 2,
  },
  heroCard: {
    backgroundColor: colors.navy,
    borderRadius: radii.lg,
    padding: spacing.xl,
    marginBottom: spacing.xl,
  },
  heroTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.white,
    lineHeight: 24,
  },
  heroSubtitle: {
    marginTop: spacing.sm,
    fontSize: 13.5,
    color: '#CBD5E1',
    lineHeight: 20,
  },
  ctaButton: {
    marginTop: spacing.lg,
    backgroundColor: colors.accent,
  },
  noCreditsNotice: {
    marginTop: spacing.sm + 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs + 2,
  },
  noCreditsNoticeText: {
    fontSize: 12.5,
    fontWeight: '500',
    color: colors.warningBorder,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  sectionCount: {
    fontSize: 12.5,
    fontWeight: '600',
    color: colors.textMuted,
  },
  itemCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    marginBottom: spacing.md,
  },
  itemPressed: {
    opacity: 0.85,
  },
  itemTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    marginBottom: spacing.sm,
  },
  itemTitle: {
    flex: 1,
    fontSize: 15.5,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  itemMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  typeBadge: {
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.sm,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  typeBadgeText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: colors.navyLight,
  },
  roleText: {
    fontSize: 12,
    fontWeight: '500',
    color: colors.textSecondary,
  },
  metaDot: {
    fontSize: 12,
    color: colors.textMuted,
  },
  dateText: {
    fontSize: 12,
    color: colors.textMuted,
  },
  centerBox: {
    alignItems: 'center',
    paddingVertical: spacing.xxl * 1.5,
  },
  loadingText: {
    marginTop: spacing.md,
    fontSize: 14,
    color: colors.textSecondary,
  },
  emptyCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.xxl,
    alignItems: 'center',
  },
  emptyTitle: {
    marginTop: spacing.md,
    fontSize: 16,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  emptyText: {
    marginTop: spacing.xs,
    fontSize: 13.5,
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
  },
});
