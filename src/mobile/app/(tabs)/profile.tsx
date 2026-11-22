import React, { useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { deleteAllAnalyses } from '../../src/api/analyses';
import { ApiError } from '../../src/api/client';
import { ErrorBanner } from '../../src/components/ErrorBanner';
import { PrimaryButton } from '../../src/components/PrimaryButton';
import { useAuth } from '../../src/context/AuthContext';
import { colors, radii, spacing } from '../../src/theme/theme';

export default function ProfileScreen() {
  const { user, logout } = useAuth();
  const [isDeletingAll, setIsDeletingAll] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const confirmDeleteAllAnalyses = () => {
    Alert.alert(
      'Tüm Analiz Geçmişini Sil',
      'KVKK kapsamında hesabınıza ait tüm sözleşme analiz raporları kalıcı olarak silinecektir. Bu işlem geri alınamaz. Devam etmek istiyor musunuz?',
      [
        { text: 'Vazgeç', style: 'cancel' },
        {
          text: 'Kalıcı Olarak Sil',
          style: 'destructive',
          onPress: () => void handleDeleteAll(),
        },
      ],
    );
  };

  const handleDeleteAll = async () => {
    setError(null);
    setSuccessMessage(null);
    setIsDeletingAll(true);

    try {
      await deleteAllAnalyses();
      setSuccessMessage('Tüm analiz geçmişiniz kalıcı olarak silindi.');
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Analiz geçmişi silinirken bir hata oluştu.');
      }
    } finally {
      setIsDeletingAll(false);
    }
  };

  const handleLogout = async () => {
    setIsLoggingOut(true);
    try {
      await logout();
    } finally {
      setIsLoggingOut(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Profil ve Gizlilik</Text>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <ErrorBanner message={error} />

        {successMessage ? (
          <View style={styles.successBanner}>
            <Ionicons
              name="checkmark-circle"
              size={20}
              color={colors.safeSolid}
              style={styles.bannerIcon}
            />
            <Text style={styles.successText}>{successMessage}</Text>
          </View>
        ) : null}

        <View style={styles.card}>
          <View style={styles.avatarRow}>
            <View style={styles.avatar}>
              <Ionicons name="person" size={26} color={colors.white} />
            </View>
            <View style={styles.userInfo}>
              <Text style={styles.label}>Hesap E-postası</Text>
              <Text style={styles.email} numberOfLines={1}>
                {user?.email ?? '-'}
              </Text>
            </View>
          </View>

          <View style={styles.divider} />

          <View style={styles.creditRow}>
            <View>
              <Text style={styles.label}>Kalan Analiz Hakkı</Text>
              <Text style={styles.creditHint}>
                Okunamayan belgelerde hakkınız düşülmez.
              </Text>
            </View>
            <View style={styles.creditPill}>
              <Text style={styles.creditValue}>
                {user?.remainingCredits ?? 0}
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.card}>
          <View style={styles.kvkkHeader}>
            <Ionicons
              name="lock-closed-outline"
              size={20}
              color={colors.navy}
              style={styles.kvkkIcon}
            />
            <Text style={styles.cardTitle}>KVKK ve Veri Gizliliği</Text>
          </View>
          <Text style={styles.kvkkText}>
            Yüklediğiniz sözleşme dosyaları sunucularımızda saklanmaz. Yalnızca
            kişisel verilerden arındırılmış analiz özetleriniz hesabınızda
            tutulur. İstediğiniz zaman tüm analiz geçmişinizi tek dokunuşla
            kalıcı olarak silebilirsiniz.
          </Text>

          <PrimaryButton
            title="Tüm Analiz Geçmişimi Sil"
            variant="danger"
            onPress={confirmDeleteAllAnalyses}
            loading={isDeletingAll}
            disabled={isLoggingOut}
            style={styles.kvkkButton}
          />
        </View>

        <PrimaryButton
          title="Çıkış Yap"
          variant="secondary"
          onPress={() => void handleLogout()}
          loading={isLoggingOut}
          disabled={isDeletingAll}
          style={styles.logoutButton}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.lg,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: colors.navy,
  },
  content: {
    padding: spacing.xl,
    paddingBottom: spacing.xxl * 2,
  },
  successBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.safeBg,
    borderWidth: 1,
    borderColor: colors.safeBorder,
    borderRadius: radii.md,
    padding: spacing.md,
    marginBottom: spacing.lg,
  },
  bannerIcon: {
    marginRight: spacing.sm,
  },
  successText: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '600',
    color: colors.safeText,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.xl,
    marginBottom: spacing.lg,
  },
  avatarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  avatar: {
    width: 50,
    height: 50,
    borderRadius: radii.pill,
    backgroundColor: colors.navy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  userInfo: {
    flex: 1,
  },
  label: {
    fontSize: 12.5,
    fontWeight: '600',
    color: colors.textMuted,
  },
  email: {
    marginTop: 2,
    fontSize: 16,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: spacing.lg,
  },
  creditRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  creditHint: {
    marginTop: 2,
    fontSize: 12.5,
    color: colors.textSecondary,
  },
  creditPill: {
    minWidth: 48,
    height: 40,
    borderRadius: radii.md,
    backgroundColor: colors.accentSoft,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  creditValue: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.navy,
  },
  kvkkHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  kvkkIcon: {
    marginRight: spacing.sm,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  kvkkText: {
    fontSize: 13.5,
    lineHeight: 20,
    color: colors.textSecondary,
  },
  kvkkButton: {
    marginTop: spacing.lg,
  },
  logoutButton: {
    marginTop: spacing.xs,
  },
});
