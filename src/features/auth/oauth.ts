import {
  GoogleSignin,
  isErrorWithCode,
  isSuccessResponse,
  statusCodes,
} from '@react-native-google-signin/google-signin';
import type { components } from '@shared/api/generated/schema';
import { env } from '@shared/config/env';
import { i18n } from '@shared/i18n';

// Native provider sign-in: opens the provider's own UI and returns the
// identity token it issues, which the backend verifies (POST
// /auth/oauth/{provider}). Returns null when the user cancels — that's not
// an error worth showing.
//
// Only Google for now. Sign in with Apple was removed until it's needed (the
// API contract still accepts `apple`); note Apple requires offering it on iOS
// whenever another social login is offered, so it must return before an iOS
// release.

export type OAuthProvider = Extract<components['schemas']['OAuthProvider'], 'google'>;

export type ProviderCredential = {
  idToken: string;
  displayName: string | null;
};

let googleConfigured = false;

function ensureGoogleConfigured() {
  if (!env.googleWebClientId) {
    throw new Error(i18n.t('auth:googleErrors.notConfigured'));
  }
  if (!googleConfigured) {
    GoogleSignin.configure({
      webClientId: env.googleWebClientId,
      iosClientId: env.googleIosClientId ?? undefined,
    });
    googleConfigured = true;
  }
}

async function getGoogleCredential(): Promise<ProviderCredential | null> {
  ensureGoogleConfigured();
  try {
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    const response = await GoogleSignin.signIn();
    if (!isSuccessResponse(response)) {
      return null;
    }
    if (!response.data.idToken) {
      throw new Error(i18n.t('auth:googleErrors.noIdToken'));
    }
    return { idToken: response.data.idToken, displayName: response.data.user.name };
  } catch (error) {
    if (isErrorWithCode(error)) {
      if (error.code === statusCodes.SIGN_IN_CANCELLED || error.code === statusCodes.IN_PROGRESS) {
        return null;
      }
      if (error.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
        throw new Error(i18n.t('auth:googleErrors.noPlayServices'));
      }
    }
    throw error;
  }
}

export function getProviderCredential(_provider: OAuthProvider): Promise<ProviderCredential | null> {
  return getGoogleCredential();
}

/** Best-effort: clears the provider's cached account so the next sign-in shows the account picker. */
export async function signOutOfProviders() {
  if (!googleConfigured) return;
  try {
    await GoogleSignin.signOut();
  } catch {
    // Not signed in with Google, or Play Services unavailable — nothing to clear.
  }
}
