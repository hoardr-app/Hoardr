import React, { useEffect } from 'react';
import { Alert, ScrollView, View } from 'react-native';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useTranslation } from 'react-i18next';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Avatar, Button, Card, ErrorState, Skeleton, Text, TextField } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import { apiErrorMessage } from '@shared/api/errors';
import { i18n } from '@shared/i18n';
import { useIsOnline } from '@shared/offline/network';
import type { RootStackParamList } from '@app/navigation/RootNavigator';
import { useMe, useRemoveAvatar, useUpdateMe } from '../api';

// Mirrors the server's rules (mock-server/openapi.yaml UpdateMeRequest).
// Messages are functions so they're looked up when shown, not at import time.
const schema = z.object({
  displayName: z
    .string()
    .trim()
    .min(1, { error: () => i18n.t('profile:validation.displayNameRequired') })
    .max(50, { error: () => i18n.t('profile:validation.displayNameTooLong') }),
  bio: z
    .string()
    .trim()
    .max(300, { error: () => i18n.t('profile:validation.bioTooLong') }),
});

type FormValues = z.infer<typeof schema>;

type Props = NativeStackScreenProps<RootStackParamList, 'EditProfile'>;

export function EditProfileScreen({ navigation }: Props) {
  const theme = useTheme();
  const { t } = useTranslation(['profile', 'common']);
  const online = useIsOnline();
  const me = useMe();
  const update = useUpdateMe();
  const removeAvatar = useRemoveAvatar();
  const {
    control,
    handleSubmit,
    reset,
    formState: { errors, isDirty },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: { displayName: '', bio: '' } });

  // Fill the form once the profile has loaded.
  const loaded = me.data;
  useEffect(() => {
    if (loaded) reset({ displayName: loaded.displayName, bio: loaded.bio ?? '' });
  }, [loaded, reset]);

  if (me.isError && !me.data) {
    return <ErrorState message={apiErrorMessage(me.error)} onRetry={() => void me.refetch()} />;
  }
  if (!me.data) {
    return (
      <View style={{ padding: theme.spacing.lg, gap: theme.spacing.md }} accessibilityLabel={t('header.loading')}>
        <Skeleton width={96} height={96} radius={48} />
        <Skeleton height={44} />
        <Skeleton height={88} />
      </View>
    );
  }

  const user = me.data;
  const onSubmit = handleSubmit(values =>
    update.mutate({ displayName: values.displayName, bio: values.bio || null }, { onSuccess: () => navigation.goBack() }),
  );
  const confirmRemoveAvatar = () =>
    Alert.alert(t('edit.removeTitle'), undefined, [
      { text: t('common:actions.cancel'), style: 'cancel' },
      { text: t('edit.removePhoto'), style: 'destructive', onPress: () => removeAvatar.mutate() },
    ]);

  return (
    <ScrollView contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.lg }} keyboardShouldPersistTaps="handled">
      {!online ? (
        <Card accessibilityRole="alert">
          <Text>{t('edit.offline')}</Text>
        </Card>
      ) : null}

      <View style={{ alignItems: 'center', gap: theme.spacing.md }}>
        <Avatar uri={user.avatarUrl} name={user.displayName} size="xl" />
        <View style={{ flexDirection: 'row', gap: theme.spacing.md }}>
          <Button label={t('edit.takePhoto')} variant="secondary" disabled={!online} onPress={() => navigation.navigate('AvatarCapture')} />
          {user.avatarUrl ? (
            <Button label={t('edit.removePhoto')} variant="secondary" disabled={!online} loading={removeAvatar.isPending} onPress={confirmRemoveAvatar} />
          ) : null}
        </View>
        {removeAvatar.isError ? <Text color="danger">{apiErrorMessage(removeAvatar.error)}</Text> : null}
      </View>

      <Controller
        control={control}
        name="displayName"
        render={({ field: { onChange, onBlur, value } }) => (
          <TextField
            label={t('edit.displayName')}
            value={value}
            onChangeText={onChange}
            onBlur={onBlur}
            maxLength={50}
            autoCapitalize="words"
            error={errors.displayName?.message}
          />
        )}
      />
      <Controller
        control={control}
        name="bio"
        render={({ field: { onChange, onBlur, value } }) => (
          <TextField
            label={t('edit.bio')}
            placeholder={t('edit.bioPlaceholder')}
            value={value}
            onChangeText={onChange}
            onBlur={onBlur}
            maxLength={300}
            multiline
            style={{ minHeight: 88, textAlignVertical: 'top' }}
            error={errors.bio?.message}
          />
        )}
      />

      {update.isError ? (
        <Text color="danger" accessibilityRole="alert">
          {apiErrorMessage(update.error)}
        </Text>
      ) : null}
      <Button label={t('edit.save')} onPress={() => void onSubmit()} loading={update.isPending} disabled={!online || !isDirty} />
    </ScrollView>
  );
}
