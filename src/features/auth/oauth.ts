import { Platform } from 'react-native';
import {
  GoogleSignin,
  isErrorWithCode,
  isSuccessResponse,
  statusCodes,
} from '@react-native-google-signin/google-signin';
import { appleAuth } from '@invertase/react-native-apple-authentication';
import type { components } from '@shared/api/generated/schema';
import { env } from '@shared/config/env';

// Native provider sign-in: each function opens the provider's own UI and
// returns the identity token it issues, which the backend verifies (POST
// /auth/oauth/{provider}). Returns null when the user cancels — that's not
// an error worth showing.

export type OAuthProvider = components['schemas']['OAuthProvider'];

export type ProviderCredential = {
  idToken: string;
  displayName: string | null;
};

let googleConfigured = false;

function ensureGoogleConfigured() {
  if (!env.googleWebClientId) {
    throw new Error("Google sign-in isn't configured for this build yet (GOOGLE_WEB_CLIENT_ID is not set).");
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
      throw new Error('Google did not return an identity token. Check the configured web client ID.');
    }
    return { idToken: response.data.idToken, displayName: response.data.user.name };
  } catch (error) {
    if (isErrorWithCode(error)) {
      if (error.code === statusCodes.SIGN_IN_CANCELLED || error.code === statusCodes.IN_PROGRESS) {
        return null;
      }
      if (error.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
        throw new Error('Google Play Services is unavailable or out of date on this device.');
      }
    }
    throw error;
  }
}

/** Sign in with Apple is iOS-only here; Apple's Android flow is web-based and not worth it for v1. */
export function isAppleSignInAvailable(): boolean {
  return Platform.OS === 'ios' && appleAuth.isSupported;
}

async function getAppleCredential(): Promise<ProviderCredential | null> {
  try {
    const response = await appleAuth.performRequest({
      requestedOperation: appleAuth.Operation.LOGIN,
      requestedScopes: [appleAuth.Scope.FULL_NAME, appleAuth.Scope.EMAIL],
    });
    if (!response.identityToken) {
      throw new Error('Apple did not return an identity token.');
    }
    const name = [response.fullName?.givenName, response.fullName?.familyName].filter(Boolean).join(' ');
    return { idToken: response.identityToken, displayName: name || null };
  } catch (error) {
    if ((error as { code?: string }).code === appleAuth.Error.CANCELED) {
      return null;
    }
    throw error;
  }
}

export function getProviderCredential(provider: OAuthProvider): Promise<ProviderCredential | null> {
  return provider === 'google' ? getGoogleCredential() : getAppleCredential();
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
