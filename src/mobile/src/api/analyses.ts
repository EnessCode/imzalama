import type {
  AnalysisDetailDto,
  CreateAnalysisPayload,
  CreateAnalysisResponseDto,
  PaginatedAnalysesDto,
} from '../types/api';
import { apiRequest } from './client';

export function getAnalyses(
  page = 1,
  pageSize = 20,
): Promise<PaginatedAnalysesDto> {
  return apiRequest<PaginatedAnalysesDto>(
    `/api/analyses?page=${page}&pageSize=${pageSize}`,
    {
      method: 'GET',
      requiresAuth: true,
    },
  );
}

export function getAnalysisById(id: string): Promise<AnalysisDetailDto> {
  return apiRequest<AnalysisDetailDto>(`/api/analyses/${id}`, {
    method: 'GET',
    requiresAuth: true,
  });
}

const CREATE_ANALYSIS_TIMEOUT_MS = 120_000;

function normalizeFileUri(uri: string): string {
  const trimmed = uri.trim();
  if (
    trimmed.startsWith('file://') ||
    trimmed.startsWith('content://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://')
  ) {
    return trimmed;
  }
  if (trimmed.startsWith('/')) {
    return `file://${trimmed}`;
  }
  return trimmed;
}

function resolveMimeType(fileName: string, mimeType?: string | null): string {
  const normalized = mimeType?.trim().toLowerCase();
  if (normalized && normalized !== 'application/octet-stream') {
    return normalized;
  }

  const lowerName = fileName.toLowerCase();
  if (lowerName.endsWith('.pdf')) {
    return 'application/pdf';
  }
  if (lowerName.endsWith('.png')) {
    return 'image/png';
  }
  if (lowerName.endsWith('.webp')) {
    return 'image/webp';
  }
  if (lowerName.endsWith('.jpg') || lowerName.endsWith('.jpeg')) {
    return 'image/jpeg';
  }

  return 'image/jpeg';
}

export function createAnalysis(
  payload: CreateAnalysisPayload,
): Promise<CreateAnalysisResponseDto> {
  if (!payload.files || payload.files.length === 0) {
    throw new Error('Lütfen analiz etmek için en az bir dosya seçin.');
  }

  const formData = new FormData();

  payload.files.forEach((file, index) => {
    const uri = normalizeFileUri(file.uri ?? '');
    if (!uri) {
      throw new Error('Geçerli bir dosya yolu bulunamadı.');
    }

    const rawMime = file.mimeType?.trim().toLowerCase();
    const fallbackName =
      rawMime === 'application/pdf' || uri.toLowerCase().endsWith('.pdf')
        ? 'sozlesme.pdf'
        : `sozlesme-sayfa-${index + 1}.jpg`;
    const name = file.name?.trim() || fallbackName;
    const type = resolveMimeType(name, file.mimeType);

    formData.append('files', {
      uri,
      name,
      type,
    } as any);
  });

  formData.append('ContractType', String(payload.contractType));
  formData.append('UserRole', String(payload.userRole));

  const trimmedTitle = payload.title?.trim();
  if (trimmedTitle) {
    formData.append('Title', trimmedTitle);
  }

  return apiRequest<CreateAnalysisResponseDto>('/api/analyses', {
    method: 'POST',
    formData,
    requiresAuth: true,
    timeoutMs: CREATE_ANALYSIS_TIMEOUT_MS,
  });
}

export function deleteAnalysis(id: string): Promise<void> {
  return apiRequest<void>(`/api/analyses/${id}`, {
    method: 'DELETE',
    requiresAuth: true,
  });
}

export function deleteAllAnalyses(): Promise<void> {
  return apiRequest<void>('/api/analyses', {
    method: 'DELETE',
    requiresAuth: true,
  });
}
