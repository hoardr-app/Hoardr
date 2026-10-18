import React, { useLayoutEffect } from 'react';
import { Alert, ScrollView, Switch, View } from 'react-native';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { Button, Chip, ErrorState, Skeleton, Text, TextField } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import { apiErrorMessage } from '@shared/api/errors';
import { i18n } from '@shared/i18n';
import type { RootStackParamList } from '@app/navigation/RootNavigator';
import {
  DEFAULT_COLLECTION_SETTINGS,
  useCollection,
  useCreateCollection,
  useDeleteCollection,
  useUpdateCollection,
  type CollectionSettings,
} from '../api';

type Props = NativeStackScreenProps<RootStackParamList, 'CollectionForm'>;

// Mirrors the server rules (name: 1-80 chars after trimming, unique per user;
// a private collection can't be tradeable — normalizeSettings enforces that
// on save, and the switch is disabled while private).
// Messages are functions so they're looked up when shown, not at import time.
const schema = z.object({
  name: z
    .string()
    .trim()
    .min(1, { error: () => i18n.t('collections:form.nameRequired') })
    .max(80, { error: () => i18n.t('collections:form.nameTooLong') }),
  visibility: z.enum(['public', 'private']),
  isTradeable: z.boolean(),
  itemKind: z.enum(['physical', 'digital']),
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
    <CollectionForm
      defaultValues={{ name: '', ...DEFAULT_COLLECTION_SETTINGS }}
      intro={t('form.intro')}
      submitLabel={t('form.create')}
      submitting={create.isPending}
      submitError={create.isError ? apiErrorMessage(create.error) : null}
      onSubmit={values => create.mutate(values, { onSuccess: c => onCreated(c.id) })}
    />
  );
}

function EditCollection({ collectionId, onSaved, onDeleted }: { collectionId: string; onSaved: () => void; onDeleted: () => void }) {
  const theme = useTheme();
  const { t } = useTranslation(['collections', 'common']);
  const collection = useCollection(collectionId);
  const update = useUpdateCollection(collectionId);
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

  const { name, itemCount, visibility, isTradeable, itemKind } = collection.data;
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
    <CollectionForm
      defaultValues={{ name, visibility, isTradeable, itemKind }}
      wasTradeable={isTradeable && itemCount > 0}
      submitLabel={t('common:actions.save')}
      submitting={update.isPending}
      submitError={update.isError ? apiErrorMessage(update.error) : remove.isError ? apiErrorMessage(remove.error) : null}
      onSubmit={values => update.mutate(values, { onSuccess: onSaved })}
      footer={<Button label={t('form.delete')} variant="danger" loading={remove.isPending} onPress={confirmDelete} />}
    />
  );
}

type CollectionFormProps = {
  defaultValues: { name: string } & CollectionSettings;
  intro?: string;
  /** Editing a tradeable collection that has items — warn before trading is turned off. */
  wasTradeable?: boolean;
  submitLabel: string;
  submitting: boolean;
  submitError: string | null;
  onSubmit: (values: FormValues) => void;
  footer?: React.ReactNode;
};

/** A labelled switch row with an explanation underneath. */
function SettingSwitch({
  label,
  hint,
  value,
  disabled,
  onChange,
}: {
  label: string;
  hint: string;
  value: boolean;
  disabled?: boolean;
  onChange: (value: boolean) => void;
}) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: theme.spacing.md, opacity: disabled ? 0.6 : 1 }}>
      <View style={{ flex: 1, gap: theme.spacing.xxs }}>
        <Text>{label}</Text>
        <Text variant="caption" color="secondary">
          {hint}
        </Text>
      </View>
      <Switch
        accessibilityLabel={label}
        accessibilityHint={hint}
        value={value}
        disabled={disabled}
        onValueChange={onChange}
        trackColor={{ true: theme.colors.brand, false: theme.colors.border }}
      />
    </View>
  );
}

function CollectionForm({ defaultValues, intro, wasTradeable, submitLabel, submitting, submitError, onSubmit, footer }: CollectionFormProps) {
  const theme = useTheme();
  const { t } = useTranslation(['collections', 'common']);
  const {
    control,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues });
  const submit = () => void handleSubmit(onSubmit)();
  const isPrivate = watch('visibility') === 'private';
  const isTradeable = watch('isTradeable') && !isPrivate;
  const itemKind = watch('itemKind');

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
            returnKeyType="done"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            onSubmitEditing={submit}
            error={errors.name?.message}
          />
        )}
      />

      <View style={{ gap: theme.spacing.lg }}>
        <Text variant="body" style={{ fontWeight: theme.typography.weights.bold }} accessibilityRole="header">
          {t('form.settings.heading')}
        </Text>

        <SettingSwitch
          label={t('form.settings.private')}
          hint={t('form.settings.privateHint')}
          value={isPrivate}
          onChange={makePrivate => {
            setValue('visibility', makePrivate ? 'private' : 'public');
            if (makePrivate) setValue('isTradeable', false);
          }}
        />

        <SettingSwitch
          label={t('form.settings.tradeable')}
          hint={isPrivate ? t('form.settings.tradeableBlockedPrivate') : t('form.settings.tradeableHint')}
          value={isTradeable}
          disabled={isPrivate}
          onChange={value => setValue('isTradeable', value)}
        />
        {wasTradeable && !isTradeable ? (
          <Text variant="caption" color="danger">
            {t('form.settings.tradeOffWarning')}
          </Text>
        ) : null}

        <View style={{ gap: theme.spacing.xs }}>
          <Text>{t('form.settings.itemKind')}</Text>
          <View style={{ flexDirection: 'row', gap: theme.spacing.sm }} accessibilityRole="radiogroup" accessibilityLabel={t('form.settings.itemKind')}>
            <Chip label={t('form.settings.physical')} selected={itemKind === 'physical'} onPress={() => setValue('itemKind', 'physical')} />
            <Chip label={t('form.settings.digital')} selected={itemKind === 'digital'} onPress={() => setValue('itemKind', 'digital')} />
          </View>
          <Text variant="caption" color="secondary">
            {itemKind === 'digital' ? t('form.settings.digitalHint') : t('form.settings.physicalHint')}
          </Text>
        </View>
      </View>

      {submitError ? <Text color="danger">{submitError}</Text> : null}
      <Button label={submitLabel} loading={submitting} onPress={submit} />
      {footer ? <View style={{ marginTop: theme.spacing.xl }}>{footer}</View> : null}
    </ScrollView>
  );
}
