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
  timeoutMs?: number;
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

interface RawHttpResponse {
  status: number;
  ok: boolean;
  text: string;
}

function parseJsonText(status: number, text: string): unknown {
  if (status === 204 || !text) {
    return undefined;
  }

  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

function sendMultipartWithXhr(
  method: string,
  url: string,
  headers: Record<string, string>,
  formData: FormData,
  timeoutMs?: number,
  signal?: AbortSignal,
): Promise<RawHttpResponse> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    let settled = false;
    let onExternalAbort: (() => void) | undefined;

    const cleanup = () => {
      if (signal && onExternalAbort) {
        signal.removeEventListener('abort', onExternalAbort);
      }
    };

    const finishResolve = (result: RawHttpResponse) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(result);
    };

    const finishReject = (err: Error & { isTimeout?: boolean }) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(err);
    };

    if (signal?.aborted) {
      finishReject(new Error('Request aborted'));
      return;
    }

    xhr.open(method, url, true);

    if (typeof timeoutMs === 'number' && timeoutMs > 0) {
      xhr.timeout = timeoutMs;
    }

    for (const [key, value] of Object.entries(headers)) {
      if (key.toLowerCase() === 'content-type') {
        continue;
      }
      xhr.setRequestHeader(key, value);
    }

    xhr.onload = () => {
      const status = xhr.status;
      finishResolve({
        status,
        ok: status >= 200 && status < 300,
        text: typeof xhr.responseText === 'string' ? xhr.responseText : '',
      });
    };

    xhr.onerror = () => {
      finishReject(new Error('Network request failed'));
    };

    xhr.ontimeout = () => {
      const timeoutError = new Error('Request timed out') as Error & {
        isTimeout?: boolean;
      };
      timeoutError.isTimeout = true;
      finishReject(timeoutError);
    };

    xhr.onabort = () => {
      finishReject(new Error('Request aborted'));
    };

    if (signal) {
      onExternalAbort = () => {
        xhr.abort();
      };
      signal.addEventListener('abort', onExternalAbort, { once: true });
    }

    xhr.send(formData as unknown as Document | XMLHttpRequestBodyInit);
  });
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
    timeoutMs,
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
  const multipartBody =
    formData ?? (body instanceof FormData ? body : undefined);

  if (multipartBody) {
    // Do NOT set Content-Type manually for FormData; React Native/Android must
    // auto-generate the multipart/form-data header with its boundary.
    delete headers['Content-Type'];
    delete headers['content-type'];
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    requestBody = JSON.stringify(body);
  }

  const url = `${API_BASE_URL}${path}`;
  let controller: AbortController | undefined;
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  let didTimeout = false;
  let onExternalAbort: (() => void) | undefined;

  let rawResponse: RawHttpResponse;
  try {
    if (multipartBody) {
      // Expo's winter fetch polyfill does not support React Native { uri, name, type }
      // FormData parts and throws "Unsupported FormDataPart implementation".
      // Use XMLHttpRequest so React Native NetworkingModule streams the file natively.
      rawResponse = await sendMultipartWithXhr(
        method,
        url,
        headers,
        multipartBody,
        timeoutMs,
        signal,
      );
    } else {
      if (typeof timeoutMs === 'number' && timeoutMs > 0) {
        controller = new AbortController();
        if (signal) {
          if (signal.aborted) {
            controller.abort();
          } else {
            onExternalAbort = () => controller?.abort();
            signal.addEventListener('abort', onExternalAbort, { once: true });
          }
        }
        timeoutId = setTimeout(() => {
          didTimeout = true;
          controller?.abort();
        }, timeoutMs);
      }

      const response = await fetch(url, {
        method,
        headers,
        body: requestBody,
        signal: controller ? controller.signal : signal,
      });

      const text = response.status === 204 ? '' : await response.text();
      rawResponse = {
        status: response.status,
        ok: response.ok,
        text,
      };
    }
  } catch (err) {
    if (__DEV__) {
      console.warn(`[apiRequest] ${method} ${url} failed:`, err);
    }
    const isTimeoutError =
      didTimeout ||
      (err instanceof Error &&
        (err as Error & { isTimeout?: boolean }).isTimeout === true);
    if (isTimeoutError) {
      throw new ApiError(
        'Sunucu yanıt vermedi (zaman aşımı). Lütfen tekrar deneyin.',
        0,
      );
    }
    throw new ApiError(
      'Sunucuya bağlanılamadı. İnternet bağlantınızı ve API adresini kontrol edin.',
      0,
    );
  } finally {
    if (timeoutId !== undefined) {
      clearTimeout(timeoutId);
    }
    if (signal && onExternalAbort) {
      signal.removeEventListener('abort', onExternalAbort);
    }
  }

  const parsed = parseJsonText(rawResponse.status, rawResponse.text);

  if (!rawResponse.ok) {
    const problem =
      parsed && typeof parsed === 'object'
        ? (parsed as ProblemDetails)
        : undefined;

    if (rawResponse.status === 401 && requiresAuth && unauthorizedListener) {
      void unauthorizedListener();
    }

    const message = resolveTurkishErrorMessage(
      rawResponse.status,
      problem,
      requiresAuth,
    );
    throw new ApiError(message, rawResponse.status, problem);
  }

  return parsed as T;
}
