import { useMutation } from '@tanstack/react-query';
import { apiClient } from '@shared/api/client';
import { useAuthStore } from './store';
import { getProviderCredential, type OAuthProvider } from './oauth';

export function useLogin() {
  const signIn = useAuthStore(s => s.signIn);

  return useMutation({
    mutationFn: async (vars: { email: string; password: string }) => {
      const { data, error } = await apiClient.POST('/auth/login', { body: vars });
      if (error) throw error;
      return data;
    },
    onSuccess: data => signIn(data),
  });
}

export function useSignup() {
  const signIn = useAuthStore(s => s.signIn);

  return useMutation({
    mutationFn: async (vars: { email: string; password: string; displayName: string }) => {
      const { data, error } = await apiClient.POST('/auth/signup', { body: vars });
      if (error) throw error;
      return data;
    },
    onSuccess: data => signIn(data),
  });
}

/** Resolves to null when the user backs out of the provider's sign-in sheet. */
export function useOAuthSignIn() {
  const signIn = useAuthStore(s => s.signIn);

  return useMutation({
    mutationFn: async (provider: OAuthProvider) => {
      const credential = await getProviderCredential(provider);
      if (!credential) return null;
      const { data, error } = await apiClient.POST('/auth/oauth/{provider}', {
        params: { path: { provider } },
        body: credential,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: data => (data ? signIn(data) : undefined),
  });
}
