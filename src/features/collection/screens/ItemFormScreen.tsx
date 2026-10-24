import React, { useLayoutEffect, useMemo, useState } from 'react';
import { ScrollView, Switch, View } from 'react-native';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Trans, useTranslation } from 'react-i18next';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Button, Card, Chip, ErrorState, Skeleton, Text, TextField } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import { apiErrorMessage } from '@shared/api/errors';
import type { RootStackParamList } from '@app/navigation/RootNavigator';
import { useCollection, useCollections, useCreateItem, useItem, useUpdateItem, type Collection, type Item } from '../api';
import { CONDITION_GRADES, conditionLabel } from '../conditionGrades';
import {
  formValuesFromItem,
  formValuesFromPrefill,
  itemFormSchemaFor,
  requestFromFormValues,
  type ItemFormValues,
} from '../itemFormSchema';
import type { ItemPrefill } from '../types';
import { TagsField } from '../components/TagsField';

type Props = NativeStackScreenProps<RootStackParamList, 'ItemForm'>;

/**
 * What the collection allows: condition required (physical), "open to trade"
 * offered (tradeable). `lockedInTrade`: the item is part of an accepted trade,
 * so it can't be moved or taken off trade (the server would refuse).
 */
type ItemRules = { requireCondition: boolean; tradeable: boolean; lockedInTrade?: boolean };

function rulesFor(collection: Pick<Collection, 'itemKind' | 'isTradeable'> | undefined, lockedInTrade = false): ItemRules {
  // Until the collection is known, assume the strictest form (it's usually already cached).
  return { requireCondition: collection?.itemKind !== 'digital', tradeable: collection?.isTradeable ?? true, lockedInTrade };
}

export function ItemFormScreen({ navigation, route }: Props) {
  const { t } = useTranslation('items');
  const params = route.params;
  const isEdit = 'itemId' in params;

  useLayoutEffect(() => {
    navigation.setOptions({ title: isEdit ? t('form.editTitle') : t('form.addTitle') });
  }, [navigation, isEdit, t]);

  // Pushed on top, so the half-filled form is still here on the way back.
  const onManageTags = (collectionId: string) => navigation.navigate('TagCategories', { collectionId });

  return 'itemId' in params ? (
    <EditItem itemId={params.itemId} onDone={() => navigation.goBack()} onManageTags={onManageTags} />
  ) : (
    <CreateItem
      collectionId={params.collectionId}
      prefill={params.prefill}
      onCreated={item => navigation.replace('ItemDetail', { itemId: item.id })}
      onManageTags={onManageTags}
    />
  );
}

function CreateItem({
  collectionId,
  prefill,
  onCreated,
  onManageTags,
}: {
  collectionId: string;
  prefill?: ItemPrefill;
  onCreated: (item: Item) => void;
  onManageTags: (collectionId: string) => void;
}) {
  const theme = useTheme();
  const { t } = useTranslation('items');
  const collection = useCollection(collectionId);
  const createItem = useCreateItem(collectionId);

  return (
    <ItemForm
      defaultValues={formValuesFromPrefill(prefill)}
      prefill={prefill}
      header={
        collection.data ? (
          <Text color="secondary">
            <Trans
              t={t}
              i18nKey="form.addingTo"
              values={{ name: collection.data.name }}
              components={{ bold: <Text style={{ fontWeight: theme.typography.weights.bold }} /> }}
            />
          </Text>
        ) : null
      }
      rules={rulesFor(collection.data)}
      tagsCollectionId={collectionId}
      onManageTags={onManageTags}
      submitLabel={t('form.submitCreate')}
      submitting={createItem.isPending}
      submitError={createItem.isError ? apiErrorMessage(createItem.error) : null}
      onSubmit={values =>
        createItem.mutate(
          { ...requestFromFormValues(values), catalogItemId: prefill?.catalogItemId ?? null },
          { onSuccess: onCreated },
        )
      }
    />
  );
}

function EditItem({
  itemId,
  onDone,
  onManageTags,
}: {
  itemId: string;
  onDone: () => void;
  onManageTags: (collectionId: string) => void;
}) {
  const theme = useTheme();
  const { t } = useTranslation('items');
  const item = useItem(itemId);
  const collections = useCollections();
  const updateItem = useUpdateItem(itemId);
  // null = unchanged; only sent when the user actually picks another collection.
  const [targetCollectionId, setTargetCollectionId] = useState<string | null>(null);

  if (item.isError) {
    return <ErrorState message={apiErrorMessage(item.error)} onRetry={() => void item.refetch()} />;
  }
  // Wait for the real item (not the list placeholder) so the form isn't
  // initialised from data that's about to change underneath it.
  if (!item.data || item.isPlaceholderData) {
    return (
      <View style={{ padding: theme.spacing.lg, gap: theme.spacing.lg }} accessibilityLabel={t('form.loading')}>
        <Skeleton height={44} />
        <Skeleton height={36} width="80%" />
        <Skeleton height={44} />
      </View>
    );
  }

  const currentCollectionId = targetCollectionId ?? item.data.collectionId;
  const moved = currentCollectionId !== item.data.collectionId;
  const otherCollections = collections.data ?? [];
  // Rules follow the collection the item will be in after saving.
  const locked = !!item.data.activeTradeId;
  const rules = rulesFor(otherCollections.find(c => c.id === currentCollectionId), locked);

  return (
    <ItemForm
      defaultValues={formValuesFromItem(item.data)}
      header={
        otherCollections.length > 1 && !locked ? (
          <View style={{ gap: theme.spacing.xs }}>
            <Text variant="caption" color="secondary">
              {t('form.collection')}
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm }} accessibilityRole="radiogroup" accessibilityLabel={t('form.collection')}>
              {otherCollections.map(c => (
                <Chip key={c.id} label={c.name} selected={c.id === currentCollectionId} onPress={() => setTargetCollectionId(c.id)} />
              ))}
            </View>
            {moved && (item.data.tags?.length ?? 0) > 0 ? (
              <Text variant="caption" color="secondary">
                {t('form.tagsClearedOnMove')}
              </Text>
            ) : null}
          </View>
        ) : null
      }
      rules={rules}
      // Tag categories are per collection: no tag editing mid-move.
      tagsCollectionId={moved ? null : item.data.collectionId}
      onManageTags={onManageTags}
      submitLabel={t('form.submitEdit')}
      submitting={updateItem.isPending}
      submitError={updateItem.isError ? apiErrorMessage(updateItem.error) : null}
      onSubmit={values =>
        updateItem.mutate(
          moved
            ? { ...requestFromFormValues(values), collectionId: currentCollectionId, tags: [] }
            : requestFromFormValues(values),
          { onSuccess: onDone },
        )
      }
    />
  );
}

type ItemFormProps = {
  defaultValues: Partial<ItemFormValues>;
  prefill?: ItemPrefill;
  /** Rendered above the fields, e.g. the target collection. */
  header?: React.ReactNode;
  rules: ItemRules;
  /** Collection whose tag categories to offer; null hides the tags section. */
  tagsCollectionId: string | null;
  onManageTags: (collectionId: string) => void;
  submitLabel: string;
  submitting: boolean;
  submitDisabled?: boolean;
  submitError: string | null;
  onSubmit: (values: ItemFormValues) => void;
};

function ItemForm({ defaultValues, prefill, header, rules, tagsCollectionId, onManageTags, submitLabel, submitting, submitDisabled, submitError, onSubmit }: ItemFormProps) {
  const theme = useTheme();
  const { t } = useTranslation('items');
  const schema = useMemo(() => itemFormSchemaFor({ requireCondition: rules.requireCondition }), [rules.requireCondition]);
  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<ItemFormValues>({ resolver: zodResolver(schema), defaultValues });
  // Nothing in a non-tradeable collection can be on offer.
  const submit = handleSubmit(values => onSubmit(rules.tradeable ? values : { ...values, isOpenToTrade: false }));

  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.lg }}>
      {header}
      {prefill?.barcode ? <ScanResultBanner prefill={prefill} /> : null}

      <Controller
        control={control}
        name="title"
        render={({ field }) => (
          <TextField
            label={t('form.name')}
            placeholder={t('form.namePlaceholder')}
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={errors.title?.message}
          />
        )}
      />

      <Controller
        control={control}
        name="conditionGrade"
        render={({ field }) => (
          <View style={{ gap: theme.spacing.xs }}>
            <Text variant="caption" color="secondary">
              {rules.requireCondition ? t('form.condition') : t('form.conditionOptional')}
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm }} accessibilityRole="radiogroup" accessibilityLabel={t('form.condition')}>
              {CONDITION_GRADES.map(grade => (
                <Chip
                  key={grade.value}
                  label={conditionLabel(grade.value)}
                  selected={field.value === grade.value}
                  // Optional (digital): tapping the selected grade clears it.
                  onPress={() => field.onChange(!rules.requireCondition && field.value === grade.value ? null : grade.value)}
                />
              ))}
            </View>
            {errors.conditionGrade ? (
              <Text variant="caption" color="danger">
                {errors.conditionGrade.message}
              </Text>
            ) : null}
          </View>
        )}
      />

      {tagsCollectionId ? (
        <Controller
          control={control}
          name="tags"
          render={({ field }) => (
            <TagsField
              collectionId={tagsCollectionId}
              value={field.value ?? []}
              onChange={field.onChange}
              onManageTags={() => onManageTags(tagsCollectionId)}
            />
          )}
        />
      ) : null}

      <Controller
        control={control}
        name="estimatedValue"
        render={({ field }) => (
          <TextField
            label={t('form.estimatedValue')}
            placeholder="0.00"
            keyboardType="decimal-pad"
            value={field.value}
            onChangeText={text => field.onChange(text.replace(',', '.'))}
            onBlur={field.onBlur}
            error={errors.estimatedValue?.message}
          />
        )}
      />

      <Controller
        control={control}
        name="notes"
        render={({ field }) => (
          <TextField
            label={t('form.notes')}
            placeholder={t('form.notesPlaceholder')}
            multiline
            textAlignVertical="top"
            style={{ minHeight: 96 }}
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={errors.notes?.message}
          />
        )}
      />

      {rules.tradeable ? (
      <Controller
        control={control}
        name="isOpenToTrade"
        render={({ field }) => (
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: theme.spacing.md }}>
            <View style={{ flex: 1, gap: theme.spacing.xxs }}>
              <Text>{t('openToTrade')}</Text>
              <Text variant="caption" color="secondary">
                {rules.lockedInTrade ? t('form.lockedInTrade') : t('form.openToTradeHint')}
              </Text>
            </View>
            <Switch
              accessibilityLabel={t('openToTrade')}
              disabled={rules.lockedInTrade}
              value={field.value}
              onValueChange={field.onChange}
              trackColor={{ true: theme.colors.brand, false: theme.colors.border }}
            />
          </View>
        )}
      />
      ) : (
        <Text variant="caption" color="secondary">
          {t('form.notTradeable')}
        </Text>
      )}

      {submitError ? <Text color="danger">{submitError}</Text> : null}
      <Button label={submitLabel} loading={submitting} disabled={submitDisabled} onPress={() => void submit()} />
    </ScrollView>
  );
}

function ScanResultBanner({ prefill }: { prefill: ItemPrefill }) {
  const theme = useTheme();
  const { t } = useTranslation('items');
  const barcode = prefill.barcode ?? '';
  const matched = !!prefill.catalogItemId;
  if (prefill.lookupSkipped) {
    return (
      <Card style={{ gap: theme.spacing.xxs, borderColor: theme.colors.warning }}>
        <Text style={{ fontWeight: theme.typography.weights.bold }}>{t('scanResult.skippedTitle')}</Text>
        <Text variant="caption" color="secondary">
          {t('scanResult.skippedBody', { barcode })}
        </Text>
      </Card>
    );
  }
  return (
    <Card style={{ gap: theme.spacing.xxs, borderColor: matched ? theme.colors.success : theme.colors.warning }}>
      <Text style={{ fontWeight: theme.typography.weights.bold }}>
        {matched ? t('scanResult.matchedTitle') : t('scanResult.unmatchedTitle')}
      </Text>
      <Text variant="caption" color="secondary">
        {matched ? t('scanResult.matchedBody', { barcode }) : t('scanResult.unmatchedBody', { barcode })}
      </Text>
    </Card>
  );
}
