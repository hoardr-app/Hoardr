import React from 'react';
import { ScrollView, View } from 'react-native';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Button, Text, TextField } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import { SocialSignInButtons } from '../components/SocialSignInButtons';
import { useLogin } from '../api';
import { apiErrorMessage } from '@shared/api/errors';
import type { AuthStackParamList } from '@app/navigation/AuthNavigator';

const schema = z.object({
  email: z.string().email('Enter a valid email'),
  password: z.string().min(1, 'Password is required'),
});

type FormValues = z.infer<typeof schema>;

type Props = NativeStackScreenProps<AuthStackParamList, 'Login'>;

export function LoginScreen({ navigation }: Props) {
  const theme = useTheme();
  const login = useLogin();
  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: 'demo@hoardr.app', password: 'password123' },
  });

  const onSubmit = handleSubmit(values => login.mutate(values));

  return (
    <ScrollView
      contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: theme.spacing.xl, gap: theme.spacing.lg }}
      style={{ backgroundColor: theme.colors.background }}>
      <Text variant="heading">Welcome back</Text>
      <Text color="secondary">Sign in to get back to your collection.</Text>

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
          <TextField
            label="Password"
            secureTextEntry
            value={field.value}
            onChangeText={field.onChange}
            error={errors.password?.message}
          />
        )}
      />

      {login.isError ? <Text color="danger">{apiErrorMessage(login.error)}</Text> : null}

      <Button label="Log in" onPress={() => onSubmit()} loading={login.isPending} />

      <SocialSignInButtons />

      <View style={{ alignItems: 'center' }}>
        <Button label="Create an account" variant="secondary" onPress={() => navigation.navigate('Signup')} />
      </View>
    </ScrollView>
  );
}
