import type {
  AuthResponseDto,
  LoginRequest,
  RegisterRequest,
  UserProfileDto,
} from '../types/api';
import { apiRequest } from './client';

export function loginUser(payload: LoginRequest): Promise<AuthResponseDto> {
  return apiRequest<AuthResponseDto>('/api/auth/login', {
    method: 'POST',
    body: payload,
    requiresAuth: false,
  });
}

export function registerUser(
  payload: RegisterRequest,
): Promise<AuthResponseDto> {
  return apiRequest<AuthResponseDto>('/api/auth/register', {
    method: 'POST',
    body: payload,
    requiresAuth: false,
  });
}

export function getCurrentUser(): Promise<UserProfileDto> {
  return apiRequest<UserProfileDto>('/api/auth/me', {
    method: 'GET',
    requiresAuth: true,
  });
}
