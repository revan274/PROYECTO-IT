import { apiRequest } from '../utils/api';
import type { LoginResponse } from '../types/app';
export type PasswordChangeResult = LoginResponse | { passwordChanged: true; token: null };
export function changeOwnPassword(currentPassword: string, newPassword: string) {
  return apiRequest<PasswordChangeResult>('/auth/password', {
    method: 'PATCH', body: JSON.stringify({ currentPassword, newPassword }),
  });
}
