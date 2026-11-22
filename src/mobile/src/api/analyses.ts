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

export function createAnalysis(
  payload: CreateAnalysisPayload,
): Promise<CreateAnalysisResponseDto> {
  const formData = new FormData();

  formData.append('File', {
    uri: payload.file.uri,
    name: payload.file.name,
    type: payload.file.mimeType,
  } as unknown as Blob);

  formData.append('ContractType', payload.contractType);
  formData.append('UserRole', payload.userRole);

  const trimmedTitle = payload.title?.trim();
  if (trimmedTitle) {
    formData.append('Title', trimmedTitle);
  }

  return apiRequest<CreateAnalysisResponseDto>('/api/analyses', {
    method: 'POST',
    formData,
    requiresAuth: true,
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
