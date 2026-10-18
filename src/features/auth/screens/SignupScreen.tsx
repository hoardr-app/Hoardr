import React from 'react';
import { ScrollView } from 'react-native';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useTranslation } from 'react-i18next';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Button, Text, TextField } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import { i18n } from '@shared/i18n';
import { SocialSignInButtons } from '../components/SocialSignInButtons';
import { useSignup } from '../api';
import { apiErrorMessage } from '@shared/api/errors';
import type { AuthStackParamList } from '@app/navigation/AuthNavigator';

// Messages are functions so they're looked up when shown, not at import time.
const schema = z.object({
  displayName: z.string().min(2, { error: () => i18n.t('auth:validation.displayNameRequired') }),
  email: z.string().email({ error: () => i18n.t('auth:validation.email') }),
  password: z.string().min(8, { error: () => i18n.t('auth:validation.passwordTooShort') }),
});

type FormValues = z.infer<typeof schema>;

type Props = NativeStackScreenProps<AuthStackParamList, 'Signup'>;

export function SignupScreen({ navigation }: Props) {
  const theme = useTheme();
  const { t } = useTranslation('auth');
  const signup = useSignup();
  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: { displayName: '', email: '', password: '' } });

  const onSubmit = handleSubmit(values => signup.mutate(values));

  return (
    <ScrollView
      contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: theme.spacing.xl, gap: theme.spacing.lg }}
      style={{ backgroundColor: theme.colors.background }}>
      <Text variant="heading">{t('signup.title')}</Text>
      <Text color="secondary">{t('signup.subtitle')}</Text>

      <Controller
        control={control}
        name="displayName"
        render={({ field }) => (
          <TextField label={t('fields.displayName')} value={field.value} onChangeText={field.onChange} error={errors.displayName?.message} />
        )}
      />
      <Controller
        control={control}
        name="email"
        render={({ field }) => (
          <TextField
            label={t('fields.email')}
            autoCapitalize="none"
            keyboardType="email-address"
            value={field.value}
            onChangeText={field.onChange}
            error={errors.email?.message}
          />
        )}
      />
      <Controller
        control={control}
        name="password"
        render={({ field }) => (
          <TextField label={t('fields.password')} secureTextEntry value={field.value} onChangeText={field.onChange} error={errors.password?.message} />
        )}
      />

      {signup.isError ? <Text color="danger">{apiErrorMessage(signup.error)}</Text> : null}

      <Button label={t('signup.submit')} onPress={() => onSubmit()} loading={signup.isPending} />

      <SocialSignInButtons />

      <Button label={t('signup.toLogin')} variant="secondary" onPress={() => navigation.navigate('Login')} />
    </ScrollView>
  );
}
