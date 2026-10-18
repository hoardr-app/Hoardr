import React from 'react';
import { ScrollView } from 'react-native';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Button, Text, TextField } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import { SocialSignInButtons } from '../components/SocialSignInButtons';
import { useSignup } from '../api';
import { apiErrorMessage } from '@shared/api/errors';
import type { AuthStackParamList } from '@app/navigation/AuthNavigator';

const schema = z.object({
  displayName: z.string().min(2, 'Tell us what to call you'),
  email: z.string().email('Enter a valid email'),
  password: z.string().min(8, 'At least 8 characters'),
});

type FormValues = z.infer<typeof schema>;

type Props = NativeStackScreenProps<AuthStackParamList, 'Signup'>;

export function SignupScreen({ navigation }: Props) {
  const theme = useTheme();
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
      <Text variant="heading">Start your collection</Text>
      <Text color="secondary">Create an account to showcase and trade.</Text>

      <Controller
        control={control}
        name="displayName"
        render={({ field }) => (
          <TextField label="Display name" value={field.value} onChangeText={field.onChange} error={errors.displayName?.message} />
        )}
      />
      <Controller
        control={control}
        name="email"
        render={({ field }) => (
          <TextField
            label="Email"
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
          <TextField label="Password" secureTextEntry value={field.value} onChangeText={field.onChange} error={errors.password?.message} />
        )}
      />

      {signup.isError ? <Text color="danger">{apiErrorMessage(signup.error)}</Text> : null}

      <Button label="Create account" onPress={() => onSubmit()} loading={signup.isPending} />

      <SocialSignInButtons />
      <Button label="Back to login" variant="secondary" onPress={() => navigation.navigate('Login')} />
    </ScrollView>
  );
}
