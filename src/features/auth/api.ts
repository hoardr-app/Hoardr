import { useMutation } from '@tanstack/react-query';
import { apiClient } from '@shared/api/client';
import { useAuthStore } from './store';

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
