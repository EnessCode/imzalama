import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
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
import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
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

const MAX_PDF_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_TOTAL_IMAGES_SIZE_BYTES = 20 * 1024 * 1024; // 20 MB total
const MAX_IMAGE_COUNT = 10;

const CONTRACT_TYPES: ContractType[] = ['RENTAL', 'EMPLOYMENT', 'GENERAL'];

function normalizeImageAsset(
  asset: ImagePicker.ImagePickerAsset,
  fallbackIndex = 1,
): UploadFileInput {
  const rawMime = asset.mimeType?.trim().toLowerCase();
  const rawHint = (asset.fileName || asset.uri || '').toLowerCase();
  let mimeType = 'image/jpeg';
  let defaultExt = '.jpg';

  if (rawMime === 'image/png' || (!rawMime && rawHint.endsWith('.png'))) {
    mimeType = 'image/png';
    defaultExt = '.png';
  } else if (
    rawMime === 'image/webp' ||
    (!rawMime && rawHint.endsWith('.webp'))
  ) {
    mimeType = 'image/webp';
    defaultExt = '.webp';
  }

  let name =
    asset.fileName?.trim() || `sozlesme-sayfa-${fallbackIndex}${defaultExt}`;
  if (!/\.(jpg|jpeg|png|webp)$/i.test(name)) {
    name = `${name}${defaultExt}`;
  }

  return {
    uri: asset.uri.trim(),
    name,
    mimeType,
    size: asset.fileSize,
  };
}

function isPdfFile(file: UploadFileInput): boolean {
  return (
    file.mimeType.toLowerCase() === 'application/pdf' ||
    file.name.toLowerCase().endsWith('.pdf')
  );
}

export default function NewAnalysisScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, updateRemainingCredits } = useAuth();
  const remainingCredits = user?.remainingCredits ?? 0;
  const hasNoCredits = remainingCredits <= 0;

  const [contractType, setContractType] = useState<ContractType>('RENTAL');
  const [userRole, setUserRole] = useState<UserRole>('TENANT');
  const [title, setTitle] = useState('');
  const [selectedFiles, setSelectedFiles] = useState<UploadFileInput[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const availableRoles = ROLES_BY_CONTRACT_TYPE[contractType];
  const hasPdfSelected =
    selectedFiles.length === 1 && isPdfFile(selectedFiles[0]);
  const selectedImages = hasPdfSelected ? [] : selectedFiles;

  const handleSelectContractType = (nextType: ContractType) => {
    setContractType(nextType);
    const matchingRoles = ROLES_BY_CONTRACT_TYPE[nextType];
    if (!matchingRoles.includes(userRole)) {
      setUserRole(matchingRoles[0]);
    }
  };

  const validatePdfSize = (size?: number): boolean => {
    if (typeof size === 'number' && size > MAX_PDF_SIZE_BYTES) {
      setError('PDF dosya boyutu en fazla 10 MB olabilir.');
      return false;
    }
    return true;
  };

  const applySelectedImages = (
    incoming: UploadFileInput[],
    appendToExisting: boolean,
  ) => {
    const base =
      appendToExisting && !hasPdfSelected ? selectedFiles : [];
    const combined = [...base, ...incoming];

    if (combined.length > MAX_IMAGE_COUNT) {
      setError(
        `En fazla ${MAX_IMAGE_COUNT} adet sözleşme fotoğrafı yükleyebilirsiniz.`,
      );
      return;
    }

    const totalSize = combined.reduce(
      (sum, item) => sum + (typeof item.size === 'number' ? item.size : 0),
      0,
    );
    if (totalSize > MAX_TOTAL_IMAGES_SIZE_BYTES) {
      setError('Fotoğrafların toplam boyutu en fazla 20 MB olabilir.');
      return;
    }

    setSelectedFiles(combined);
  };

  const handlePickPdf = async () => {
    if (hasNoCredits) {
      return;
    }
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
      if (!asset.uri?.trim()) {
        setError('Seçilen PDF dosyasının yolu okunamadı.');
        return;
      }
      if (!validatePdfSize(asset.size)) {
        return;
      }

      const fileName = asset.name?.trim() || 'sozlesme.pdf';
      const normalizedMime = asset.mimeType?.trim();
      setSelectedFiles([
        {
          uri: asset.uri.trim(),
          name: fileName.toLowerCase().endsWith('.pdf')
            ? fileName
            : `${fileName}.pdf`,
          mimeType: normalizedMime || 'application/pdf',
          size: asset.size,
        },
      ]);
    } catch {
      setError('PDF dosyası seçilirken bir hata oluştu.');
    }
  };

  const launchCamera = async (appendToExisting: boolean) => {
    setError(null);
    const existingCount =
      appendToExisting && !hasPdfSelected ? selectedFiles.length : 0;
    if (existingCount >= MAX_IMAGE_COUNT) {
      setError(
        `En fazla ${MAX_IMAGE_COUNT} adet sözleşme fotoğrafı yükleyebilirsiniz.`,
      );
      return;
    }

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

      const file = normalizeImageAsset(result.assets[0], existingCount + 1);
      applySelectedImages([file], appendToExisting);
    } catch {
      setError('Kamera açılırken bir hata oluştu.');
    }
  };

  const launchGallery = async (appendToExisting: boolean) => {
    setError(null);
    const existingCount =
      appendToExisting && !hasPdfSelected ? selectedFiles.length : 0;
    const remainingSlots = MAX_IMAGE_COUNT - existingCount;
    if (remainingSlots <= 0) {
      setError(
        `En fazla ${MAX_IMAGE_COUNT} adet sözleşme fotoğrafı yükleyebilirsiniz.`,
      );
      return;
    }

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
        allowsMultipleSelection: true,
        selectionLimit: remainingSlots,
        quality: 0.85,
      });

      if (result.canceled || !result.assets?.length) {
        return;
      }

      const normalized = result.assets.map((asset, idx) =>
        normalizeImageAsset(asset, existingCount + idx + 1),
      );
      applySelectedImages(normalized, appendToExisting);
    } catch {
      setError('Galeriden fotoğraf seçilirken bir hata oluştu.');
    }
  };

  const handlePickImage = (appendToExisting = false) => {
    if (hasNoCredits) {
      return;
    }
    const shouldAppend =
      appendToExisting || (!hasPdfSelected && selectedFiles.length > 0);

    Alert.alert(
      shouldAppend ? 'Sayfa Ekle' : 'Sözleşme Fotoğrafı',
      shouldAppend
        ? 'Yeni sözleşme sayfasının fotoğrafını çekebilir veya galerinizden seçebilirsiniz.'
        : 'Sözleşmenizin fotoğrafını çekebilir veya galerinizden birden fazla sayfa seçebilirsiniz.',
      [
        {
          text: 'Fotoğraf Çek',
          onPress: () => void launchCamera(shouldAppend),
        },
        {
          text: 'Galeriden Seç',
          onPress: () => void launchGallery(shouldAppend),
        },
        { text: 'Vazgeç', style: 'cancel' },
      ],
    );
  };

  const handleRemoveFileAt = (indexToRemove: number) => {
    setError(null);
    setSelectedFiles((prev) => prev.filter((_, idx) => idx !== indexToRemove));
  };

  const handleSubmit = async () => {
    if (hasNoCredits) {
      return;
    }
    setError(null);

    if (selectedFiles.length === 0) {
      setError(
        'Lütfen analiz etmek için bir PDF veya sözleşme fotoğrafı seçin.',
      );
      return;
    }

    if (title.trim().length > 300) {
      setError('Sözleşme başlığı en fazla 300 karakter olabilir.');
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await createAnalysis({
        files: selectedFiles,
        title: title.trim() || undefined,
        contractType,
        userRole,
      });

      updateRemainingCredits(result.remainingCredits);
      setTitle('');
      setSelectedFiles([]);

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
            Hak: {remainingCredits}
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
            contentContainerStyle={[
              styles.content,
              {
                paddingBottom:
                  spacing.xxl + Math.max(insets.bottom, spacing.lg),
              },
            ]}
            keyboardShouldPersistTaps="handled"
          >
            {hasNoCredits ? (
              <View style={styles.warningBanner} accessibilityRole="alert">
                <Ionicons
                  name="warning"
                  size={20}
                  color={colors.warningSolid}
                  style={styles.warningIcon}
                />
                <Text style={styles.warningBannerText}>
                  Analiz hakkınız kalmadı. Yeni sözleşme analizi başlatamazsınız.
                </Text>
              </View>
            ) : null}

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
                  disabled={hasNoCredits}
                  style={({ pressed }) => [
                    styles.uploadCard,
                    hasNoCredits && styles.disabledControl,
                    pressed && !hasNoCredits && styles.pressed,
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
                  onPress={() => handlePickImage(false)}
                  disabled={hasNoCredits}
                  style={({ pressed }) => [
                    styles.uploadCard,
                    hasNoCredits && styles.disabledControl,
                    pressed && !hasNoCredits && styles.pressed,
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
                  <Text style={styles.uploadCardSub}>
                    1-10 Sayfa • JPG, PNG, WEBP
                  </Text>
                </Pressable>
              </View>

              {hasPdfSelected ? (
                <View style={styles.selectedFileCard}>
                  <Ionicons
                    name="document-attach"
                    size={22}
                    color={colors.navy}
                  />
                  <View style={styles.selectedFileInfo}>
                    <Text style={styles.selectedFileName} numberOfLines={1}>
                      {selectedFiles[0].name}
                    </Text>
                    <Text style={styles.selectedFileMeta}>
                      PDF Belgesi
                      {selectedFiles[0].size
                        ? ` • ${(selectedFiles[0].size / (1024 * 1024)).toFixed(2)} MB`
                        : ''}
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => setSelectedFiles([])}
                    hitSlop={10}
                    accessibilityLabel="Seçili PDF dosyasını kaldır"
                  >
                    <Ionicons
                      name="close-circle"
                      size={22}
                      color={colors.textMuted}
                    />
                  </Pressable>
                </View>
              ) : null}

              {selectedImages.length > 0 ? (
                <View style={styles.imageListContainer}>
                  <View style={styles.imageListHeader}>
                    <Text style={styles.imageListCount}>
                      Seçilen Sayfalar ({selectedImages.length}/{MAX_IMAGE_COUNT}
                      )
                    </Text>
                    <Pressable
                      onPress={() => setSelectedFiles([])}
                      hitSlop={8}
                    >
                      <Text style={styles.clearAllText}>Tümünü Temizle</Text>
                    </Pressable>
                  </View>

                  {selectedImages.map((img, index) => (
                    <View
                      key={`${img.uri}-${index}`}
                      style={styles.imagePageRow}
                    >
                      <Image
                        source={{ uri: img.uri }}
                        style={styles.pageThumbnail}
                        resizeMode="cover"
                      />
                      <View style={styles.selectedFileInfo}>
                        <Text style={styles.pageBadgeText}>
                          Sayfa {index + 1}
                        </Text>
                        <Text
                          style={styles.selectedFileMeta}
                          numberOfLines={1}
                        >
                          {img.name}
                          {img.size
                            ? ` • ${(img.size / (1024 * 1024)).toFixed(2)} MB`
                            : ''}
                        </Text>
                      </View>
                      <Pressable
                        onPress={() => handleRemoveFileAt(index)}
                        hitSlop={10}
                        accessibilityLabel={`Sayfa ${index + 1} fotoğrafını kaldır`}
                      >
                        <Ionicons
                          name="close-circle"
                          size={22}
                          color={colors.textMuted}
                        />
                      </Pressable>
                    </View>
                  ))}

                  {selectedImages.length < MAX_IMAGE_COUNT ? (
                    <Pressable
                      onPress={() => handlePickImage(true)}
                      disabled={hasNoCredits}
                      style={({ pressed }) => [
                        styles.addPageButton,
                        hasNoCredits && styles.disabledControl,
                        pressed && !hasNoCredits && styles.pressed,
                      ]}
                    >
                      <Ionicons
                        name="add-circle-outline"
                        size={20}
                        color={colors.navy}
                      />
                      <Text style={styles.addPageButtonText}>Sayfa Ekle</Text>
                    </Pressable>
                  ) : null}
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
              disabled={remainingCredits <= 0 || selectedFiles.length === 0}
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
  warningBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: colors.warningBg,
    borderWidth: 1,
    borderColor: colors.warningBorder,
    borderRadius: radii.md,
    padding: spacing.md,
    marginBottom: spacing.lg,
  },
  warningIcon: {
    marginRight: spacing.sm,
    marginTop: 1,
  },
  warningBannerText: {
    flex: 1,
    color: colors.warningText,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '600',
  },
  disabledControl: {
    opacity: 0.5,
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
  imageListContainer: {
    marginTop: spacing.md,
    gap: spacing.sm,
  },
  imageListHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  imageListCount: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.navy,
  },
  clearAllText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: colors.textMuted,
  },
  imagePageRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radii.md,
    padding: spacing.sm + 2,
    gap: spacing.md,
  },
  pageThumbnail: {
    width: 48,
    height: 60,
    borderRadius: radii.sm,
    backgroundColor: colors.border,
  },
  pageBadgeText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.navy,
  },
  addPageButton: {
    marginTop: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs + 2,
    backgroundColor: colors.accentSoft,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: radii.md,
    paddingVertical: spacing.sm + 4,
  },
  addPageButtonText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.navy,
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
