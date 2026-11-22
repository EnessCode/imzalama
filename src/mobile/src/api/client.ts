import type { ProblemDetails } from '../types/api';
import { getStoredToken } from './tokenStorage';

const RAW_API_URL =
  process.env.EXPO_PUBLIC_API_URL?.trim() || 'http://localhost:5080';

export const API_BASE_URL = RAW_API_URL.replace(/\/+$/, '');

type UnauthorizedListener = () => void | Promise<void>;
let unauthorizedListener: UnauthorizedListener | null = null;

export function setUnauthorizedListener(
  listener: UnauthorizedListener | null,
): void {
  unauthorizedListener = listener;
}

export class ApiError extends Error {
  readonly status: number;
  readonly title?: string;
  readonly detail?: string;
  readonly errors?: Record<string, string[]>;

  constructor(
    message: string,
    status: number,
    problem?: ProblemDetails,
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.title = problem?.title;
    this.detail = problem?.detail;
    this.errors = problem?.errors;
  }

  get isUnauthorized(): boolean {
    return this.status === 401;
  }

  get isInsufficientCredits(): boolean {
    return this.status === 402;
  }

  get isUnprocessableDocument(): boolean {
    return this.status === 422;
  }

  get isAiServiceUnavailable(): boolean {
    return this.status === 502;
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  formData?: FormData;
  requiresAuth?: boolean;
  signal?: AbortSignal;
}

function resolveTurkishErrorMessage(
  status: number,
  problem: ProblemDetails | undefined,
  requiresAuth: boolean,
): string {
  if (status === 422) {
    return (
      problem?.detail?.trim() ||
      'Belge okunamadı. Lütfen daha net bir PDF veya fotoğraf yükleyip tekrar deneyin.'
    );
  }

  if (status === 402) {
    return 'Yeterli analiz hakkınız kalmadı. Yeni analiz yapabilmek için kredi gerekmektedir.';
  }

  if (status === 502) {
    return 'Yapay zeka analiz servisine şu anda ulaşılamıyor. Analiz hakkınız düşülmedi, lütfen biraz sonra tekrar deneyin.';
  }

  if (status === 401) {
    return requiresAuth
      ? 'Oturumunuzun süresi doldu. Lütfen tekrar giriş yapın.'
      : 'E-posta adresi veya şifre hatalı.';
  }

  if (status === 409) {
    return 'Bu e-posta adresi ile kayıtlı bir hesap zaten mevcut.';
  }

  if (status === 404) {
    return 'İstenen kayıt bulunamadı.';
  }

  if (status === 400 && problem?.errors) {
    const messages = Object.values(problem.errors)
      .flat()
      .filter((item): item is string => Boolean(item?.trim()));
    if (messages.length > 0) {
      return messages.join('\n');
    }
  }

  if (problem?.detail?.trim()) {
    return problem.detail.trim();
  }

  return 'Beklenmeyen bir hata oluştu. Lütfen tekrar deneyin.';
}

async function parseResponseBody(response: Response): Promise<unknown> {
  if (response.status === 204) {
    return undefined;
  }

  const text = await response.text();
  if (!text) {
    return undefined;
  }

  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const {
    method = 'GET',
    body,
    formData,
    requiresAuth = true,
    signal,
  } = options;

  const headers: Record<string, string> = {
    Accept: 'application/json, application/problem+json',
  };

  if (requiresAuth) {
    const token = await getStoredToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }

  let requestBody: BodyInit | undefined;
  if (formData) {
    requestBody = formData;
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    requestBody = JSON.stringify(body);
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: requestBody,
      signal,
    });
  } catch {
    throw new ApiError(
      'Sunucuya bağlanılamadı. İnternet bağlantınızı ve API adresini kontrol edin.',
      0,
    );
  }

  const parsed = await parseResponseBody(response);

  if (!response.ok) {
    const problem =
      parsed && typeof parsed === 'object'
        ? (parsed as ProblemDetails)
        : undefined;

    if (response.status === 401 && requiresAuth && unauthorizedListener) {
      void unauthorizedListener();
    }

    const message = resolveTurkishErrorMessage(
      response.status,
      problem,
      requiresAuth,
    );
    throw new ApiError(message, response.status, problem);
  }

  return parsed as T;
}
