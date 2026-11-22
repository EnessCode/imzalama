import type { ContractType, RiskSeverity, UserRole } from '../types/api';
import { colors } from '../theme/theme';

export const CONTRACT_TYPE_LABELS: Record<ContractType, string> = {
  RENTAL: 'Kira Sözleşmesi',
  EMPLOYMENT: 'İş Sözleşmesi',
  GENERAL: 'Genel Sözleşme',
};

export const USER_ROLE_LABELS: Record<UserRole, string> = {
  TENANT: 'Kiracı',
  LANDLORD: 'Ev Sahibi',
  EMPLOYEE: 'Çalışan',
  EMPLOYER: 'İşveren',
  SIGNER: 'İmzalayan',
};

export const ROLES_BY_CONTRACT_TYPE: Record<ContractType, UserRole[]> = {
  RENTAL: ['TENANT', 'LANDLORD'],
  EMPLOYMENT: ['EMPLOYEE', 'EMPLOYER'],
  GENERAL: ['SIGNER'],
};

export const SEVERITY_META: Record<
  RiskSeverity,
  {
    label: string;
    bg: string;
    border: string;
    text: string;
    solid: string;
  }
> = {
  CRITICAL: {
    label: 'KRİTİK',
    bg: colors.criticalBg,
    border: colors.criticalBorder,
    text: colors.criticalText,
    solid: colors.criticalSolid,
  },
  WARNING: {
    label: 'UYARI',
    bg: colors.warningBg,
    border: colors.warningBorder,
    text: colors.warningText,
    solid: colors.warningSolid,
  },
  SAFE: {
    label: 'GÜVENLİ',
    bg: colors.safeBg,
    border: colors.safeBorder,
    text: colors.safeText,
    solid: colors.safeSolid,
  },
};

export function getRiskScoreTheme(score: number): {
  label: string;
  bg: string;
  border: string;
  text: string;
  solid: string;
} {
  if (score >= 80) {
    return {
      label: 'Düşük Risk',
      bg: colors.safeBg,
      border: colors.safeBorder,
      text: colors.safeText,
      solid: colors.safeSolid,
    };
  }
  if (score >= 50) {
    return {
      label: 'Orta Risk',
      bg: colors.warningBg,
      border: colors.warningBorder,
      text: colors.warningText,
      solid: colors.warningSolid,
    };
  }
  return {
    label: 'Yüksek Risk',
    bg: colors.criticalBg,
    border: colors.criticalBorder,
    text: colors.criticalText,
    solid: colors.criticalSolid,
  };
}

export function formatTurkishDate(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    return isoDate;
  }
  return new Intl.DateTimeFormat('tr-TR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}
