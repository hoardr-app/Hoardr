import React, { useLayoutEffect } from 'react';
import { Alert, ScrollView, View } from 'react-native';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { Button, ErrorState, Skeleton, Text, TextField } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import { apiErrorMessage } from '@shared/api/errors';
import { i18n } from '@shared/i18n';
import type { RootStackParamList } from '@app/navigation/RootNavigator';
import { useCollection, useCreateCollection, useDeleteCollection, useRenameCollection } from '../api';

type Props = NativeStackScreenProps<RootStackParamList, 'CollectionForm'>;

// Mirrors the server rule (1-80 chars after trimming; uniqueness is checked server-side).
// Messages are functions so they're looked up when shown, not at import time.
const schema = z.object({
  name: z
    .string()
    .trim()
    .min(1, { error: () => i18n.t('collections:form.nameRequired') })
    .max(80, { error: () => i18n.t('collections:form.nameTooLong') }),
});

type FormValues = z.infer<typeof schema>;

export function CollectionFormScreen({ navigation, route }: Props) {
  const collectionId = route.params?.collectionId;
  const { t } = useTranslation(['collections', 'common']);

  useLayoutEffect(() => {
    navigation.setOptions({ title: collectionId ? t('titles.editCollection') : t('titles.newCollection') });
  }, [navigation, collectionId, t]);

  if (!collectionId) {
    return <CreateCollection onCreated={id => navigation.replace('CollectionDetail', { collectionId: id })} />;
  }
  return (
    <EditCollection
      collectionId={collectionId}
      onSaved={() => navigation.goBack()}
      // Pop the edit screen *and* the now-deleted collection's screen.
      onDeleted={() => navigation.popTo('Main', { screen: 'Collection' })}
    />
  );
}

function CreateCollection({ onCreated }: { onCreated: (collectionId: string) => void }) {
  const { t } = useTranslation(['collections', 'common']);
  const create = useCreateCollection();
  return (
    <NameForm
      defaultName=""
      intro={t('form.intro')}
      submitLabel={t('form.create')}
      submitting={create.isPending}
      submitError={create.isError ? apiErrorMessage(create.error) : null}
      onSubmit={({ name }) => create.mutate(name, { onSuccess: c => onCreated(c.id) })}
    />
  );
}

function EditCollection({ collectionId, onSaved, onDeleted }: { collectionId: string; onSaved: () => void; onDeleted: () => void }) {
  const theme = useTheme();
  const { t } = useTranslation(['collections', 'common']);
  const collection = useCollection(collectionId);
  const rename = useRenameCollection(collectionId);
  const remove = useDeleteCollection(collectionId);

  if (collection.isError) {
    return <ErrorState message={apiErrorMessage(collection.error)} onRetry={() => void collection.refetch()} />;
  }
  if (!collection.data) {
    return (
      <View style={{ padding: theme.spacing.lg }} accessibilityLabel={t('form.loading')}>
        <Skeleton height={44} />
      </View>
    );
  }

  const { name, itemCount } = collection.data;
  const confirmDelete = () =>
    Alert.alert(
      t('form.deleteTitle', { name }),
      itemCount > 0 ? t('form.deleteBody', { count: itemCount }) : t('form.deleteBodyEmpty'),
      [
        { text: t('common:actions.cancel'), style: 'cancel' },
        { text: t('common:actions.delete'), style: 'destructive', onPress: () => remove.mutate(undefined, { onSuccess: onDeleted }) },
      ],
    );

  return (
    <NameForm
      defaultName={name}
      submitLabel={t('common:actions.save')}
      submitting={rename.isPending}
      submitError={rename.isError ? apiErrorMessage(rename.error) : remove.isError ? apiErrorMessage(remove.error) : null}
      onSubmit={values => rename.mutate(values.name, { onSuccess: onSaved })}
      footer={<Button label={t('form.delete')} variant="danger" loading={remove.isPending} onPress={confirmDelete} />}
    />
  );
}

type NameFormProps = {
  defaultName: string;
  intro?: string;
  submitLabel: string;
  submitting: boolean;
  submitError: string | null;
  onSubmit: (values: FormValues) => void;
  footer?: React.ReactNode;
};

function NameForm({ defaultName, intro, submitLabel, submitting, submitError, onSubmit, footer }: NameFormProps) {
  const theme = useTheme();
  const { t } = useTranslation(['collections', 'common']);
  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: { name: defaultName } });
  const submit = () => void handleSubmit(onSubmit)();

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
            autoFocus
            returnKeyType="done"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            onSubmitEditing={submit}
            error={errors.name?.message}
          />
        )}
      />
      {submitError ? <Text color="danger">{submitError}</Text> : null}
      <Button label={submitLabel} loading={submitting} onPress={submit} />
      {footer ? <View style={{ marginTop: theme.spacing.xl }}>{footer}</View> : null}
    </ScrollView>
  );
}
