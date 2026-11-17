import React, { useLayoutEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { Button, ErrorState, Skeleton, Text, TextField } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import { apiErrorCode, apiErrorMessage } from '@shared/api/errors';
import { i18n } from '@shared/i18n';
import { useIsOnline } from '@shared/offline/network';
import { uuidv4 } from '@shared/utils/id';
import type { RootStackParamList } from '@app/navigation/RootNavigator';
import { useCreateGroup, useGroup, useUpdateGroup, type GroupFields } from '../api';

type Props = NativeStackScreenProps<RootStackParamList, 'GroupForm'>;

// Mirrors the server rules: name 3-60 characters (unique — the server says
// so with 409 name_taken), description up to 500.
const schema = z.object({
  name: z
    .string()
    .trim()
    .min(3, { error: () => i18n.t('groups:form.nameTooShort') })
    .max(60, { error: () => i18n.t('groups:form.nameTooLong') }),
  description: z
    .string()
    .trim()
    .max(500, { error: () => i18n.t('groups:form.descriptionTooLong') }),
});

type FormValues = z.infer<typeof schema>;

const toFields = (values: FormValues): GroupFields => ({ name: values.name, description: values.description || null });

export function GroupFormScreen({ navigation, route }: Props) {
  const groupId = route.params?.groupId;
  const { t } = useTranslation('groups');

  useLayoutEffect(() => {
    navigation.setOptions({ title: groupId ? t('form.editTitle') : t('form.newTitle') });
  }, [navigation, groupId, t]);

  if (!groupId) return <CreateGroup onCreated={id => navigation.replace('GroupDetail', { groupId: id })} />;
  return <EditGroup groupId={groupId} onSaved={() => navigation.goBack()} />;
}

function CreateGroup({ onCreated }: { onCreated: (groupId: string) => void }) {
  const { t } = useTranslation('groups');
  const create = useCreateGroup();
  // One client id per draft: retrying after a lost response can't create a second group.
  const [draftId] = useState(uuidv4);
  return (
    <GroupForm
      defaultValues={{ name: '', description: '' }}
      intro={t('form.intro')}
      submitLabel={t('form.create')}
      submitting={create.isPending}
      error={create.error}
      onSubmit={values => create.mutate({ id: draftId, ...toFields(values) }, { onSuccess: g => onCreated(g.id) })}
    />
  );
}

function EditGroup({ groupId, onSaved }: { groupId: string; onSaved: () => void }) {
  const theme = useTheme();
  const { t } = useTranslation(['groups', 'common']);
  const group = useGroup(groupId);
  const update = useUpdateGroup(groupId);

  if (group.isError && !group.data) {
    return <ErrorState message={apiErrorMessage(group.error)} onRetry={() => void group.refetch()} />;
  }
  if (!group.data) {
    return (
      <View style={{ padding: theme.spacing.lg }} accessibilityLabel={t('detail.loading')}>
        <Skeleton height={44} />
      </View>
    );
  }
  return (
    <GroupForm
      defaultValues={{ name: group.data.name, description: group.data.description ?? '' }}
      submitLabel={t('common:actions.save')}
      submitting={update.isPending}
      error={update.error}
      onSubmit={values => update.mutate(toFields(values), { onSuccess: onSaved })}
    />
  );
}

type GroupFormProps = {
  defaultValues: FormValues;
  intro?: string;
  submitLabel: string;
  submitting: boolean;
  error: unknown;
  onSubmit: (values: FormValues) => void;
};

function GroupForm({ defaultValues, intro, submitLabel, submitting, error, onSubmit }: GroupFormProps) {
  const theme = useTheme();
  const { t } = useTranslation('groups');
  const online = useIsOnline();
  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues });
  const submit = () => void handleSubmit(onSubmit)();
  // A taken name belongs next to the name field; anything else under the form.
  const nameTaken = apiErrorCode(error) === 'name_taken';

  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.lg }}>
      {intro ? <Text color="secondary">{intro}</Text> : null}
      <Controller
        control={control}
        name="name"
        render={({ field }) => (
          <TextField
            label={t('form.nameLabel')}
            placeholder={t('form.namePlaceholder')}
            autoFocus={!defaultValues.name}
            maxLength={60}
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={errors.name?.message ?? (nameTaken ? t('form.nameTaken') : undefined)}
          />
        )}
      />
      <Controller
        control={control}
        name="description"
        render={({ field }) => (
          <TextField
            label={t('form.descriptionLabel')}
            placeholder={t('form.descriptionPlaceholder')}
            multiline
            maxLength={500}
            style={{ minHeight: 96, textAlignVertical: 'top' }}
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={errors.description?.message}
          />
        )}
      />
      {error && !nameTaken ? <Text color="danger">{apiErrorMessage(error)}</Text> : null}
      {!online ? (
        <Text variant="caption" color="secondary">
          {t('form.offline')}
        </Text>
      ) : null}
      <Button label={submitLabel} loading={submitting} disabled={!online} onPress={submit} />
    </ScrollView>
  );
}
