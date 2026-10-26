import React, { useEffect, useLayoutEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, View } from 'react-native';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { Badge, Button, Card, ErrorState, Skeleton, Text, TextField } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import { apiErrorMessage } from '@shared/api/errors';
import { i18n } from '@shared/i18n';
import { useIsOnline } from '@shared/offline/network';
import type { RootStackParamList } from '@app/navigation/RootNavigator';
import {
  MIN_CATALOG_QUERY,
  useAddWant,
  useCatalogSearch,
  useDeleteWant,
  useUpdateWant,
  useWishlist,
  type CatalogItem,
  type WishlistEntry,
  type WishlistPriority,
} from '../api';
import { PriorityPicker } from '../components/PriorityPicker';

type Props = NativeStackScreenProps<RootStackParamList, 'WantForm'>;

/** What the barcode scanner hands back to this screen. */
export type WantPrefill = { catalogItem?: CatalogItem; unknownBarcode?: string };

const DEBOUNCE_MS = 300;

// Mirrors the server rules (title 1-120 chars after trimming, notes up to 300).
const schema = z.object({
  title: z
    .string()
    .trim()
    .min(1, { error: () => i18n.t('wishlist:form.titleRequired') })
    .max(120, { error: () => i18n.t('wishlist:form.titleTooLong') }),
  priority: z.enum(['high', 'normal', 'low']),
  notes: z
    .string()
    .trim()
    .max(300, { error: () => i18n.t('wishlist:form.notesTooLong') }),
});

type FormValues = z.infer<typeof schema>;

export function WantFormScreen({ navigation, route }: Props) {
  const { t } = useTranslation('wishlist');
  const entryId = route.params && 'entryId' in route.params ? route.params.entryId : undefined;

  useLayoutEffect(() => {
    navigation.setOptions({ title: entryId ? t('form.editTitle') : t('form.addTitle') });
  }, [navigation, entryId, t]);

  if (entryId) {
    return <EditWant entryId={entryId} onDone={() => navigation.goBack()} />;
  }
  const prefill = route.params && 'prefill' in route.params ? route.params.prefill : undefined;
  return <AddWant prefill={prefill} onScan={() => navigation.navigate('BarcodeScanner', { purpose: 'want' })} onDone={() => navigation.goBack()} />;
}

// ---- adding: pick what it is, then the details ----

type Choice = { kind: 'catalog'; item: CatalogItem } | { kind: 'typed'; title: string };

function AddWant({ prefill, onScan, onDone }: { prefill?: WantPrefill; onScan: () => void; onDone: () => void }) {
  const theme = useTheme();
  const { t } = useTranslation('wishlist');
  const online = useIsOnline();
  const add = useAddWant();
  const [choice, setChoice] = useState<Choice | null>(prefill?.catalogItem ? { kind: 'catalog', item: prefill.catalogItem } : null);
  const [unknownBarcode, setUnknownBarcode] = useState(prefill?.unknownBarcode);

  // The scanner comes back here with what it found.
  useEffect(() => {
    if (prefill?.catalogItem) setChoice({ kind: 'catalog', item: prefill.catalogItem });
    setUnknownBarcode(prefill?.unknownBarcode);
  }, [prefill]);

  if (!choice) {
    return <WhatPicker unknownBarcode={unknownBarcode} onScan={onScan} onPick={c => setChoice(c)} />;
  }

  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.lg }}>
      {choice.kind === 'catalog' ? (
        <Card style={{ gap: theme.spacing.sm }}>
          <Text variant="caption" color="secondary">
            {t('form.selected')}
          </Text>
          <Text variant="title">{choice.item.name}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Badge label={t('form.catalogEntry')} />
            <Button label={t('form.change')} variant="secondary" onPress={() => setChoice(null)} />
          </View>
        </Card>
      ) : null}
      <WantDetailsForm
        defaultValues={{ title: choice.kind === 'catalog' ? choice.item.name : choice.title, priority: 'normal', notes: '' }}
        titleEditable={choice.kind === 'typed'}
        submitLabel={t('form.save')}
        submitting={add.isPending}
        submitError={!online ? t('form.offline') : add.isError ? apiErrorMessage(add.error) : null}
        disabled={!online}
        onSubmit={values =>
          add.mutate(
            {
              ...(choice.kind === 'catalog' ? { catalogItemId: choice.item.id } : { title: values.title }),
              priority: values.priority,
              notes: values.notes || null,
            },
            { onSuccess: onDone },
          )
        }
        footer={choice.kind === 'typed' ? <Button label={t('form.change')} variant="secondary" onPress={() => setChoice(null)} /> : null}
      />
    </ScrollView>
  );
}

/** Step one: search the catalog, scan a barcode, or keep what was typed. */
function WhatPicker({ unknownBarcode, onScan, onPick }: { unknownBarcode?: string; onScan: () => void; onPick: (choice: Choice) => void }) {
  const theme = useTheme();
  const { t } = useTranslation('wishlist');
  const [text, setText] = useState('');
  const [q, setQ] = useState('');

  // Don't search on every keystroke.
  useEffect(() => {
    const timer = setTimeout(() => setQ(text.trim()), DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [text]);

  const search = useCatalogSearch(q);
  const typed = text.trim();

  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.lg }}>
      {unknownBarcode ? (
        <Text color="danger" accessibilityRole="alert">
          {t('form.scannedUnknown', { barcode: unknownBarcode })}
        </Text>
      ) : null}
      <View style={{ gap: theme.spacing.xs }}>
        <TextField
          label={t('form.searchLabel')}
          placeholder={t('form.searchPlaceholder')}
          value={text}
          onChangeText={setText}
          autoFocus
          autoCorrect={false}
          returnKeyType="search"
          onSubmitEditing={() => setQ(typed)}
        />
        <Text variant="caption" color="secondary">
          {t('form.searchHint')}
        </Text>
      </View>
      <Button label={t('form.scan')} variant="secondary" onPress={onScan} />

      {typed ? (
        <Button label={t('form.useTyped', { q: typed })} variant="secondary" onPress={() => onPick({ kind: 'typed', title: typed })} />
      ) : null}

      {q.length >= MIN_CATALOG_QUERY ? (
        <View style={{ gap: theme.spacing.sm }}>
          <Text variant="title" accessibilityRole="header">
            {t('form.catalogResults')}
          </Text>
          {search.isFetching && !search.data ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }} accessibilityLabel={t('form.searching')}>
              <ActivityIndicator />
              <Text color="secondary">{t('form.searching')}</Text>
            </View>
          ) : search.isError ? (
            <Text color="danger">{t('form.searchFailed')}</Text>
          ) : search.data?.length ? (
            search.data.map(item => <CatalogRow key={item.id} item={item} onPress={() => onPick({ kind: 'catalog', item })} />)
          ) : search.data ? (
            <Text color="secondary">{t('form.noCatalogResults', { q })}</Text>
          ) : null}
        </View>
      ) : null}
    </ScrollView>
  );
}

function CatalogRow({ item, onPress }: { item: CatalogItem; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={item.name} onPress={onPress} style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}>
      <Card style={{ paddingVertical: theme.spacing.md }}>
        <Text style={{ fontWeight: theme.typography.weights.medium }}>{item.name}</Text>
      </Card>
    </Pressable>
  );
}

// ---- editing ----

function EditWant({ entryId, onDone }: { entryId: string; onDone: () => void }) {
  const theme = useTheme();
  const { t } = useTranslation(['wishlist', 'common']);
  const online = useIsOnline();
  const wishlist = useWishlist();
  const update = useUpdateWant(entryId);
  const remove = useDeleteWant();
  const entry = wishlist.data?.find(w => w.id === entryId);

  if (!entry) {
    if (wishlist.isPending) {
      return (
        <View style={{ padding: theme.spacing.lg }} accessibilityLabel={t('list.loading')}>
          <Skeleton height={44} />
        </View>
      );
    }
    return wishlist.isError ? (
      <ErrorState message={apiErrorMessage(wishlist.error)} onRetry={() => void wishlist.refetch()} />
    ) : (
      <ErrorState message={t('common:errors.noLongerExists')} />
    );
  }

  const confirmRemove = (want: WishlistEntry) =>
    Alert.alert(t('list.removeTitle', { title: want.title }), undefined, [
      { text: t('common:actions.cancel'), style: 'cancel' },
      { text: t('list.remove'), style: 'destructive', onPress: () => remove.mutate(want, { onSuccess: onDone }) },
    ]);

  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.lg }}>
      {entry.catalogItemId ? (
        <Card style={{ gap: theme.spacing.sm }}>
          <Text variant="title">{entry.title}</Text>
          <Badge label={t('form.catalogEntry')} />
        </Card>
      ) : null}
      <WantDetailsForm
        defaultValues={{ title: entry.title, priority: entry.priority, notes: entry.notes ?? '' }}
        titleEditable={!entry.catalogItemId}
        submitLabel={t('form.saveChanges')}
        submitting={update.isPending}
        submitError={!online ? t('list.offline') : update.isError ? apiErrorMessage(update.error) : remove.isError ? apiErrorMessage(remove.error) : null}
        disabled={!online}
        onSubmit={values =>
          update.mutate(
            {
              ...(entry.catalogItemId || values.title === entry.title ? {} : { title: values.title }),
              priority: values.priority,
              notes: values.notes || null,
            },
            { onSuccess: onDone },
          )
        }
        footer={<Button label={t('form.delete')} variant="danger" loading={remove.isPending} disabled={!online} onPress={() => confirmRemove(entry)} />}
      />
    </ScrollView>
  );
}

// ---- the shared details form ----

type DetailsProps = {
  defaultValues: { title: string; priority: WishlistPriority; notes: string };
  /** Free-text wants only; a catalog want's title is the catalog's name. */
  titleEditable: boolean;
  submitLabel: string;
  submitting: boolean;
  submitError: string | null;
  disabled: boolean;
  onSubmit: (values: FormValues) => void;
  footer?: React.ReactNode;
};

function WantDetailsForm({ defaultValues, titleEditable, submitLabel, submitting, submitError, disabled, onSubmit, footer }: DetailsProps) {
  const theme = useTheme();
  const { t } = useTranslation('wishlist');
  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues });
  const submit = () => void handleSubmit(onSubmit)();

  return (
    <View style={{ gap: theme.spacing.lg }}>
      {titleEditable ? (
        <Controller
          control={control}
          name="title"
          render={({ field }) => (
            <TextField
              label={t('form.titleLabel')}
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              maxLength={120}
              error={errors.title?.message}
            />
          )}
        />
      ) : null}
      <Controller control={control} name="priority" render={({ field }) => <PriorityPicker value={field.value} onChange={field.onChange} />} />
      <Controller
        control={control}
        name="notes"
        render={({ field }) => (
          <TextField
            label={t('form.notesLabel')}
            placeholder={t('form.notesPlaceholder')}
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            multiline
            maxLength={300}
            error={errors.notes?.message}
          />
        )}
      />
      {submitError ? (
        <Text color="danger" accessibilityRole="alert">
          {submitError}
        </Text>
      ) : null}
      <Button label={submitLabel} loading={submitting} disabled={disabled} onPress={submit} />
      {footer ? <View style={{ marginTop: theme.spacing.md }}>{footer}</View> : null}
    </View>
  );
}
