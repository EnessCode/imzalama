import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Link } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { ApiError } from '../../src/api/client';
import { ErrorBanner } from '../../src/components/ErrorBanner';
import { PrimaryButton } from '../../src/components/PrimaryButton';
import { useAuth } from '../../src/context/AuthContext';
import { colors, radii, spacing } from '../../src/theme/theme';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function RegisterScreen() {
  const { register } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const validate = (): boolean => {
    let valid = true;
    const trimmedEmail = email.trim();

    if (!trimmedEmail) {
      setEmailError('E-posta adresi zorunludur.');
      valid = false;
    } else if (!EMAIL_REGEX.test(trimmedEmail)) {
      setEmailError('Geçerli bir e-posta adresi girin.');
      valid = false;
    } else {
      setEmailError(null);
    }

    if (!password) {
      setPasswordError('Şifre zorunludur.');
      valid = false;
    } else if (password.length < 8) {
      setPasswordError('Şifre en az 8 karakter olmalıdır.');
      valid = false;
    } else {
      setPasswordError(null);
    }

    if (!confirmPassword) {
      setConfirmError('Şifre tekrarı zorunludur.');
      valid = false;
    } else if (confirmPassword !== password) {
      setConfirmError('Şifreler eşleşmiyor.');
      valid = false;
    } else {
      setConfirmError(null);
    }

    return valid;
  };

  const handleRegister = async () => {
    setApiError(null);
    if (!validate()) {
      return;
    }

    setIsSubmitting(true);
    try {
      await register(email, password);
    } catch (error) {
      if (error instanceof ApiError) {
        setApiError(error.message);
      } else {
        setApiError('Kayıt işlemi sırasında beklenmeyen bir hata oluştu.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.brandHeader}>
            <View style={styles.logoBadge}>
              <Ionicons
                name="shield-checkmark"
                size={30}
                color={colors.white}
              />
            </View>
            <Text style={styles.brandName}>İmzalama</Text>
            <Text style={styles.brandTagline}>
              Ücretsiz hesabınızı oluşturun ve ilk 3 analizinizi hemen yapın.
            </Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>Hesap Oluştur</Text>
            <Text style={styles.cardSubtitle}>
              Kira, iş ve genel sözleşmelerinizi saniyeler içinde inceleyin.
            </Text>

            <ErrorBanner message={apiError} />

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>E-posta</Text>
              <TextInput
                style={[styles.input, emailError && styles.inputError]}
                placeholder="ornek@eposta.com"
                placeholderTextColor={colors.textMuted}
                value={email}
                onChangeText={(value) => {
                  setEmail(value);
                  if (emailError) setEmailError(null);
                }}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
                editable={!isSubmitting}
              />
              {emailError ? (
                <Text style={styles.fieldError}>{emailError}</Text>
              ) : null}
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Şifre</Text>
              <TextInput
                style={[styles.input, passwordError && styles.inputError]}
                placeholder="En az 8 karakter"
                placeholderTextColor={colors.textMuted}
                value={password}
                onChangeText={(value) => {
                  setPassword(value);
                  if (passwordError) setPasswordError(null);
                }}
                secureTextEntry
                autoCapitalize="none"
                autoComplete="new-password"
                editable={!isSubmitting}
              />
              {passwordError ? (
                <Text style={styles.fieldError}>{passwordError}</Text>
              ) : null}
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Şifre Tekrar</Text>
              <TextInput
                style={[styles.input, confirmError && styles.inputError]}
                placeholder="Şifrenizi tekrar girin"
                placeholderTextColor={colors.textMuted}
                value={confirmPassword}
                onChangeText={(value) => {
                  setConfirmPassword(value);
                  if (confirmError) setConfirmError(null);
                }}
                secureTextEntry
                autoCapitalize="none"
                autoComplete="new-password"
                editable={!isSubmitting}
              />
              {confirmError ? (
                <Text style={styles.fieldError}>{confirmError}</Text>
              ) : null}
            </View>

            <View style={styles.creditHint}>
              <Ionicons
                name="gift-outline"
                size={18}
                color={colors.infoText}
                style={styles.creditHintIcon}
              />
              <Text style={styles.creditHintText}>
                Yeni hesaplara 3 ücretsiz sözleşme analiz hakkı tanımlanır.
              </Text>
            </View>

            <PrimaryButton
              title="Kayıt Ol"
              onPress={handleRegister}
              loading={isSubmitting}
            />

            <View style={styles.footerRow}>
              <Text style={styles.footerText}>Zaten hesabınız var mı?</Text>
              <Link href="/(auth)/login" asChild>
                <Pressable disabled={isSubmitting}>
                  <Text style={styles.footerLink}>Giriş Yap</Text>
                </Pressable>
              </Link>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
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
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: spacing.xl,
  },
  brandHeader: {
    alignItems: 'center',
    marginBottom: spacing.xl,
  },
  logoBadge: {
    width: 60,
    height: 60,
    borderRadius: radii.lg,
    backgroundColor: colors.navy,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  brandName: {
    fontSize: 26,
    fontWeight: '800',
    color: colors.navy,
  },
  brandTagline: {
    marginTop: spacing.xs,
    fontSize: 13.5,
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 19,
    maxWidth: 290,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.xl,
  },
  cardTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  cardSubtitle: {
    marginTop: 4,
    marginBottom: spacing.xl,
    fontSize: 14,
    color: colors.textSecondary,
    lineHeight: 20,
  },
  fieldGroup: {
    marginBottom: spacing.lg,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textPrimary,
    marginBottom: 6,
  },
  input: {
    height: 48,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    fontSize: 15,
    color: colors.textPrimary,
    backgroundColor: colors.surfaceMuted,
  },
  inputError: {
    borderColor: colors.criticalSolid,
    backgroundColor: colors.criticalBg,
  },
  fieldError: {
    marginTop: 5,
    fontSize: 12.5,
    color: colors.criticalText,
  },
  creditHint: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.infoBg,
    borderWidth: 1,
    borderColor: colors.infoBorder,
    borderRadius: radii.md,
    padding: spacing.md,
    marginBottom: spacing.lg,
  },
  creditHintIcon: {
    marginRight: spacing.sm,
  },
  creditHintText: {
    flex: 1,
    fontSize: 13,
    color: colors.infoText,
    lineHeight: 18,
    fontWeight: '500',
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: spacing.xl,
    gap: 6,
  },
  footerText: {
    fontSize: 14,
    color: colors.textSecondary,
  },
  footerLink: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.navy,
  },
});
