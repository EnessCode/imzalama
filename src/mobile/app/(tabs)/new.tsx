import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { createAnalysis } from '../../src/api/analyses';
import { ApiError } from '../../src/api/client';
import { ErrorBanner } from '../../src/components/ErrorBanner';
import { PrimaryButton } from '../../src/components/PrimaryButton';
import { useAuth } from '../../src/context/AuthContext';
import { colors, radii, spacing } from '../../src/theme/theme';
import type {
  ContractType,
  UploadFileInput,
  UserRole,
} from '../../src/types/api';
import {
  CONTRACT_TYPE_LABELS,
  ROLES_BY_CONTRACT_TYPE,
  USER_ROLE_LABELS,
} from '../../src/utils/format';

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

const CONTRACT_TYPES: ContractType[] = ['RENTAL', 'EMPLOYMENT', 'GENERAL'];

function normalizeImageAsset(
  asset: ImagePicker.ImagePickerAsset,
): UploadFileInput {
  const rawMime = asset.mimeType?.toLowerCase();
  let mimeType = 'image/jpeg';
  let defaultExt = '.jpg';

  if (rawMime === 'image/png') {
    mimeType = 'image/png';
    defaultExt = '.png';
  } else if (rawMime === 'image/webp') {
    mimeType = 'image/webp';
    defaultExt = '.webp';
  }

  let name = asset.fileName?.trim() || `sozlesme-foto${defaultExt}`;
  if (!/\.(jpg|jpeg|png|webp)$/i.test(name)) {
    name = `${name}${defaultExt}`;
  }

  return {
    uri: asset.uri,
    name,
    mimeType,
    size: asset.fileSize,
  };
}

export default function NewAnalysisScreen() {
  const router = useRouter();
  const { user, updateRemainingCredits } = useAuth();

  const [contractType, setContractType] = useState<ContractType>('RENTAL');
  const [userRole, setUserRole] = useState<UserRole>('TENANT');
  const [title, setTitle] = useState('');
  const [selectedFile, setSelectedFile] = useState<UploadFileInput | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const availableRoles = ROLES_BY_CONTRACT_TYPE[contractType];

  const handleSelectContractType = (nextType: ContractType) => {
    setContractType(nextType);
    const matchingRoles = ROLES_BY_CONTRACT_TYPE[nextType];
    if (!matchingRoles.includes(userRole)) {
      setUserRole(matchingRoles[0]);
    }
  };

  const validateFileSize = (size?: number): boolean => {
    if (typeof size === 'number' && size > MAX_FILE_SIZE_BYTES) {
      setError('Dosya boyutu en fazla 10 MB olabilir.');
      return false;
    }
    return true;
  };

  const handlePickPdf = async () => {
    setError(null);
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: 'application/pdf',
        copyToCacheDirectory: true,
        multiple: false,
      });

      if (result.canceled || !result.assets?.[0]) {
        return;
      }

      const asset = result.assets[0];
      if (!validateFileSize(asset.size)) {
        return;
      }

      const fileName = asset.name?.trim() || 'sozlesme.pdf';
      setSelectedFile({
        uri: asset.uri,
        name: fileName.toLowerCase().endsWith('.pdf')
          ? fileName
          : `${fileName}.pdf`,
        mimeType: asset.mimeType || 'application/pdf',
        size: asset.size,
      });
    } catch {
      setError('PDF dosyası seçilirken bir hata oluştu.');
    }
  };

  const launchCamera = async () => {
    setError(null);
    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        setError(
          'Fotoğraf çekebilmek için cihaz ayarlarından kamera izni vermeniz gerekir.',
        );
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        quality: 0.85,
      });

      if (result.canceled || !result.assets?.[0]) {
        return;
      }

      const file = normalizeImageAsset(result.assets[0]);
      if (!validateFileSize(file.size)) {
        return;
      }
      setSelectedFile(file);
    } catch {
      setError('Kamera açılırken bir hata oluştu.');
    }
  };

  const launchGallery = async () => {
    setError(null);
    try {
      const permission =
        await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        setError(
          'Galeriden seçim yapabilmek için fotoğraf erişim izni vermeniz gerekir.',
        );
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.85,
      });

      if (result.canceled || !result.assets?.[0]) {
        return;
      }

      const file = normalizeImageAsset(result.assets[0]);
      if (!validateFileSize(file.size)) {
        return;
      }
      setSelectedFile(file);
    } catch {
      setError('Galeriden fotoğraf seçilirken bir hata oluştu.');
    }
  };

  const handlePickImage = () => {
    Alert.alert(
      'Sözleşme Fotoğrafı',
      'Sözleşmenizin fotoğrafını çekebilir veya galerinizden seçebilirsiniz.',
      [
        { text: 'Fotoğraf Çek', onPress: () => void launchCamera() },
        { text: 'Galeriden Seç', onPress: () => void launchGallery() },
        { text: 'Vazgeç', style: 'cancel' },
      ],
    );
  };

  const handleSubmit = async () => {
    setError(null);

    if (!selectedFile) {
      setError('Lütfen analiz etmek için bir PDF veya sözleşme fotoğrafı seçin.');
      return;
    }

    if (title.trim().length > 300) {
      setError('Sözleşme başlığı en fazla 300 karakter olabilir.');
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await createAnalysis({
        file: selectedFile,
        title: title.trim() || undefined,
        contractType,
        userRole,
      });

      updateRemainingCredits(result.remainingCredits);
      setTitle('');
      setSelectedFile(null);

      router.push(`/analyses/${result.id}`);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Sözleşme analizi sırasında beklenmeyen bir hata oluştu.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Yeni Sözleşme Analizi</Text>
        <View style={styles.creditPill}>
          <Text style={styles.creditPillText}>
            Hak: {user?.remainingCredits ?? 0}
          </Text>
        </View>
      </View>

      {isSubmitting ? (
        <View style={styles.loadingState}>
          <View style={styles.loadingCard}>
            <ActivityIndicator size="large" color={colors.navy} />
            <Text style={styles.loadingTitle}>
              Belge okunuyor ve hukuki riskler inceleniyor...
            </Text>
            <Text style={styles.loadingSubtitle}>
              Kişisel verileriniz otomatik maskeleniyor ve sözleşme maddeleri
              Türk hukuku kurallarına göre analiz ediliyor. Bu işlem 15-45
              saniye sürebilir.
            </Text>
          </View>
        </View>
      ) : (
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
          >
            <ErrorBanner message={error} />

            <View style={styles.section}>
              <Text style={styles.sectionLabel}>1. Sözleşme Türü</Text>
              <View style={styles.optionRow}>
                {CONTRACT_TYPES.map((type) => {
                  const active = contractType === type;
                  return (
                    <Pressable
                      key={type}
                      onPress={() => handleSelectContractType(type)}
                      style={[
                        styles.optionChip,
                        active && styles.optionChipActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.optionChipText,
                          active && styles.optionChipTextActive,
                        ]}
                      >
                        {CONTRACT_TYPE_LABELS[type]}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={styles.section}>
              <Text style={styles.sectionLabel}>2. Sözleşmedeki Rolünüz</Text>
              <View style={styles.optionRow}>
                {availableRoles.map((role) => {
                  const active = userRole === role;
                  return (
                    <Pressable
                      key={role}
                      onPress={() => setUserRole(role)}
                      style={[
                        styles.optionChip,
                        active && styles.optionChipActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.optionChipText,
                          active && styles.optionChipTextActive,
                        ]}
                      >
                        {USER_ROLE_LABELS[role]}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={styles.section}>
              <Text style={styles.sectionLabel}>
                3. Sözleşme Başlığı (İsteğe Bağlı)
              </Text>
              <TextInput
                style={styles.input}
                placeholder="Örn: Kadıköy Ev Kira Sözleşmesi"
                placeholderTextColor={colors.textMuted}
                value={title}
                onChangeText={setTitle}
                maxLength={300}
              />
            </View>

            <View style={styles.section}>
              <Text style={styles.sectionLabel}>4. Belge Yükle</Text>
              <View style={styles.uploadRow}>
                <Pressable
                  onPress={() => void handlePickPdf()}
                  style={({ pressed }) => [
                    styles.uploadCard,
                    pressed && styles.pressed,
                  ]}
                >
                  <Ionicons
                    name="document-text-outline"
                    size={26}
                    color={colors.navy}
                  />
                  <Text style={styles.uploadCardTitle}>PDF Seç</Text>
                  <Text style={styles.uploadCardSub}>Maks. 10 MB</Text>
                </Pressable>

                <Pressable
                  onPress={handlePickImage}
                  style={({ pressed }) => [
                    styles.uploadCard,
                    pressed && styles.pressed,
                  ]}
                >
                  <Ionicons
                    name="camera-outline"
                    size={26}
                    color={colors.navy}
                  />
                  <Text style={styles.uploadCardTitle}>
                    Fotoğraf Çek / Galeriden Seç
                  </Text>
                  <Text style={styles.uploadCardSub}>JPG, PNG, WEBP</Text>
                </Pressable>
              </View>

              {selectedFile ? (
                <View style={styles.selectedFileCard}>
                  <Ionicons
                    name={
                      selectedFile.mimeType === 'application/pdf'
                        ? 'document-attach'
                        : 'image'
                    }
                    size={22}
                    color={colors.navy}
                  />
                  <View style={styles.selectedFileInfo}>
                    <Text style={styles.selectedFileName} numberOfLines={1}>
                      {selectedFile.name}
                    </Text>
                    <Text style={styles.selectedFileMeta}>
                      {selectedFile.mimeType === 'application/pdf'
                        ? 'PDF Belgesi'
                        : 'Fotoğraf'}{' '}
                      {selectedFile.size
                        ? `• ${(selectedFile.size / (1024 * 1024)).toFixed(2)} MB`
                        : ''}
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => setSelectedFile(null)}
                    hitSlop={10}
                    accessibilityLabel="Seçili dosyayı kaldır"
                  >
                    <Ionicons
                      name="close-circle"
                      size={22}
                      color={colors.textMuted}
                    />
                  </Pressable>
                </View>
              ) : null}
            </View>

            <View style={styles.privacyBadge}>
              <Ionicons
                name="shield-checkmark-outline"
                size={20}
                color={colors.infoText}
                style={styles.privacyIcon}
              />
              <Text style={styles.privacyText}>
                Belgeleriniz sunucuda saklanmaz; T.C. Kimlik, IBAN ve telefon
                bilgileri analiz öncesi otomatik maskelenir.
              </Text>
            </View>

            <PrimaryButton
              title="Analizi Başlat"
              onPress={() => void handleSubmit()}
              disabled={!selectedFile}
            />
          </ScrollView>
        </KeyboardAvoidingView>
      )}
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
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
  creditPill: {
    backgroundColor: colors.accentSoft,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
  },
  creditPillText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: colors.navy,
  },
  content: {
    padding: spacing.xl,
    paddingBottom: spacing.xxl * 2,
  },
  section: {
    marginBottom: spacing.xl,
  },
  sectionLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: spacing.sm + 2,
  },
  optionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  optionChip: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm + 2,
  },
  optionChipActive: {
    backgroundColor: colors.navy,
    borderColor: colors.navy,
  },
  optionChipText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  optionChipTextActive: {
    color: colors.white,
  },
  input: {
    height: 48,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    fontSize: 15,
    color: colors.textPrimary,
  },
  uploadRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  uploadCard: {
    flex: 1,
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.borderStrong,
    borderRadius: radii.md,
    padding: spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 120,
  },
  pressed: {
    opacity: 0.82,
  },
  uploadCardTitle: {
    marginTop: spacing.sm,
    fontSize: 13.5,
    fontWeight: '700',
    color: colors.navy,
    textAlign: 'center',
  },
  uploadCardSub: {
    marginTop: 4,
    fontSize: 11.5,
    color: colors.textMuted,
    textAlign: 'center',
  },
  selectedFileCard: {
    marginTop: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.navy,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: spacing.md,
  },
  selectedFileInfo: {
    flex: 1,
  },
  selectedFileName: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  selectedFileMeta: {
    marginTop: 2,
    fontSize: 12,
    color: colors.textSecondary,
  },
  privacyBadge: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: colors.infoBg,
    borderWidth: 1,
    borderColor: colors.infoBorder,
    borderRadius: radii.md,
    padding: spacing.md,
    marginBottom: spacing.xl,
  },
  privacyIcon: {
    marginRight: spacing.sm,
    marginTop: 1,
  },
  privacyText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 19,
    color: colors.infoText,
    fontWeight: '500',
  },
  loadingState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
  },
  loadingCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.xxl,
    alignItems: 'center',
    width: '100%',
  },
  loadingTitle: {
    marginTop: spacing.lg,
    fontSize: 16.5,
    fontWeight: '700',
    color: colors.navy,
    textAlign: 'center',
    lineHeight: 23,
  },
  loadingSubtitle: {
    marginTop: spacing.sm,
    fontSize: 13.5,
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
  },
});
