import { i18n } from '@shared/i18n';

// Matches the API's error envelope: { error: { code, message, details? } }
// (see ARCHITECTURE.md §8 API Design, and mock-server/openapi.yaml Error schema).

type ApiErrorBody = { error: { code: string; message: string; details?: unknown } };

function isApiErrorBody(value: unknown): value is ApiErrorBody {
  return (
    typeof value === 'object' &&
    value !== null &&
    'error' in value &&
    typeof (value as { error?: unknown }).error === 'object'
  );
}

export function apiErrorMessage(error: unknown, fallback: string = i18n.t('common:errors.generic')): string {
  if (isApiErrorBody(error)) return error.error.message;
  if (error instanceof Error) return error.message;
  return fallback;
}

/** The API's error code ("not_a_member", "name_taken", …), or null for anything else. */
export function apiErrorCode(error: unknown): string | null {
  return isApiErrorBody(error) ? error.error.code : null;
}
