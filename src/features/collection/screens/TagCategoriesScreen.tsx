import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Button, Card, EmptyState, ErrorState, ReorderableList, Skeleton, Text, TextField, moveItem } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import { apiErrorMessage } from '@shared/api/errors';
import type { RootStackParamList } from '@app/navigation/RootNavigator';
import {
  useCreateTagCategory,
  useCreateTagValue,
  useDeleteTagCategory,
  useDeleteTagValue,
  useRenameTagCategory,
  useRenameTagValue,
  useReorderTagValues,
  useTagCategories,
  type TagCategory,
  type TagValue,
} from '../tagsApi';

type Props = NativeStackScreenProps<RootStackParamList, 'TagCategories'>;

const VALUE_ROW_HEIGHT = 48;

/** Text input + button that submits a trimmed, non-empty string and clears itself on success. */
function AddField({
  label,
  placeholder,
  buttonLabel,
  pending,
  error,
  onAdd,
}: {
  label: string;
  placeholder: string;
  buttonLabel: string;
  pending: boolean;
  error: string | null;
  onAdd: (text: string, clear: () => void) => void;
}) {
  const theme = useTheme();
  const [text, setText] = useState('');
  const submit = () => text.trim() && onAdd(text.trim(), () => setText(''));
  return (
    <View style={{ gap: theme.spacing.xs }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: theme.spacing.sm }}>
        <View style={{ flex: 1 }}>
          <TextField label={label} placeholder={placeholder} value={text} onChangeText={setText} onSubmitEditing={submit} returnKeyType="done" />
        </View>
        <Button label={buttonLabel} variant="secondary" loading={pending} disabled={!text.trim()} onPress={submit} />
      </View>
      {error ? (
        <Text variant="caption" color="danger">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

/** Shows text; tapping it switches to an inline input. */
function EditableLabel({
  text,
  renameLabel,
  inputLabel,
  variant = 'body',
  onSave,
}: {
  text: string;
  /** Spoken label of the tappable text, e.g. "Rename category Rarity". */
  renameLabel: string;
  /** Spoken label of the input while editing. */
  inputLabel: string;
  variant?: 'body' | 'title';
  onSave: (next: string) => void;
}) {
  const theme = useTheme();
  const [draft, setDraft] = useState<string | null>(null);

  if (draft === null) {
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={renameLabel} onPress={() => setDraft(text)} hitSlop={theme.spacing.xs}>
        <Text variant={variant} numberOfLines={1}>
          {text}
        </Text>
      </Pressable>
    );
  }
  const commit = () => {
    const next = draft.trim();
    setDraft(null);
    if (next && next !== text) onSave(next);
  };
  return (
    <TextInput
      autoFocus
      accessibilityLabel={inputLabel}
      value={draft}
      onChangeText={setDraft}
      onSubmitEditing={commit}
      onBlur={commit}
      returnKeyType="done"
      style={{
        color: theme.colors.textPrimary,
        fontSize: theme.typography.sizes[variant === 'title' ? 'lg' : 'md'],
        borderBottomWidth: 1,
        borderColor: theme.colors.brand,
        paddingVertical: theme.spacing.xxs,
      }}
    />
  );
}

function CategoryCard({ collectionId, category, onDragActiveChange }: { collectionId: string; category: TagCategory; onDragActiveChange: (active: boolean) => void }) {
  const theme = useTheme();
  const { t } = useTranslation(['tags', 'common']);
  const renameCategory = useRenameTagCategory(collectionId);
  const deleteCategory = useDeleteTagCategory(collectionId);
  const createValue = useCreateTagValue(collectionId);
  const renameValue = useRenameTagValue(collectionId);
  const deleteValue = useDeleteTagValue(collectionId);
  const reorder = useReorderTagValues(collectionId);

  const values = [...category.values].sort((a, b) => a.position - b.position);
  const firstError = [renameCategory, deleteCategory, renameValue, deleteValue, reorder].find(m => m.isError)?.error;

  const confirmDeleteCategory = () =>
    Alert.alert(t('manage.deleteCategoryTitle', { name: category.name }), t('manage.deleteCategoryBody'), [
      { text: t('common:actions.cancel'), style: 'cancel' },
      { text: t('common:actions.delete'), style: 'destructive', onPress: () => deleteCategory.mutate(category.id) },
    ]);

  const confirmDeleteValue = (value: TagValue) =>
    Alert.alert(
      t('manage.deleteValueTitle', { label: value.label }),
      t('manage.deleteValueBody', { label: value.label, category: category.name }),
      [
        { text: t('common:actions.cancel'), style: 'cancel' },
        { text: t('common:actions.delete'), style: 'destructive', onPress: () => deleteValue.mutate({ categoryId: category.id, valueId: value.id }) },
      ],
    );

  return (
    <Card style={{ gap: theme.spacing.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md }}>
        <View style={{ flex: 1 }}>
          <EditableLabel
            text={category.name}
            renameLabel={t('manage.renameCategory', { name: category.name })}
            inputLabel={t('manage.newCategoryName', { name: category.name })}
            variant="title"
            onSave={name => renameCategory.mutate({ categoryId: category.id, name })}
          />
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={t('manage.deleteCategoryA11y', { name: category.name })} onPress={confirmDeleteCategory} hitSlop={theme.spacing.sm}>
          <Text color="danger">{t('common:actions.delete')}</Text>
        </Pressable>
      </View>

      {values.length > 1 ? (
        <Text variant="caption" color="secondary">
          {t('manage.dragHint', { category: category.name })}
        </Text>
      ) : null}

      <ReorderableList
        data={values}
        rowHeight={VALUE_ROW_HEIGHT}
        keyExtractor={v => v.id}
        itemLabel={v => v.label}
        onDragActiveChange={onDragActiveChange}
        onReorder={(from, to) =>
          reorder.mutate({ categoryId: category.id, valueIds: moveItem(values, from, to).map(v => v.id) })
        }
        renderItem={value => (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md }}>
            <View style={{ flex: 1 }}>
              <EditableLabel
                text={value.label}
                renameLabel={t('manage.renameValue', { category: category.name, label: value.label })}
                inputLabel={t('manage.newValueName', { category: category.name, label: value.label })}
                onSave={label => renameValue.mutate({ categoryId: category.id, valueId: value.id, label })}
              />
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('manage.deleteValueA11y', { label: value.label })}
              onPress={() => confirmDeleteValue(value)}
              hitSlop={theme.spacing.sm}
              style={{ paddingHorizontal: theme.spacing.sm }}>
              <Text color="secondary">✕</Text>
            </Pressable>
          </View>
        )}
      />

      <AddField
        label={t('manage.addValue', { category: category.name })}
        placeholder={
          values.length ? t('manage.valuePlaceholder', { example: values[values.length - 1].label }) : t('manage.valuePlaceholderEmpty')
        }
        buttonLabel={t('common:actions.add')}
        pending={createValue.isPending}
        error={createValue.isError ? apiErrorMessage(createValue.error) : null}
        onAdd={(label, clear) => createValue.mutate({ categoryId: category.id, label }, { onSuccess: clear })}
      />

      {firstError ? (
        <Text variant="caption" color="danger" accessibilityRole="alert">
          {apiErrorMessage(firstError)}
        </Text>
      ) : null}
    </Card>
  );
}

export function TagCategoriesScreen({ route }: Props) {
  const theme = useTheme();
  const { t } = useTranslation(['tags', 'common']);
  const { collectionId } = route.params;
  const categories = useTagCategories(collectionId);
  const createCategory = useCreateTagCategory(collectionId);
  const [dragging, setDragging] = useState(false);

  if (categories.isError) {
    return <ErrorState message={apiErrorMessage(categories.error)} onRetry={() => void categories.refetch()} />;
  }

  return (
    <ScrollView scrollEnabled={!dragging} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.lg }}>
      <Text color="secondary">{t('manage.intro')}</Text>

      <AddField
        label={t('manage.newCategory')}
        placeholder={t('manage.newCategoryPlaceholder')}
        buttonLabel={t('common:actions.add')}
        pending={createCategory.isPending}
        error={createCategory.isError ? apiErrorMessage(createCategory.error) : null}
        onAdd={(name, clear) => createCategory.mutate(name, { onSuccess: clear })}
      />

      {categories.isPending ? (
        <Skeleton height={160} radius={theme.radii.lg} />
      ) : categories.data.length === 0 ? (
        <EmptyState title={t('manage.emptyTitle')} message={t('manage.emptyMessage')} />
      ) : (
        categories.data.map(category => (
          <CategoryCard key={category.id} collectionId={collectionId} category={category} onDragActiveChange={setDragging} />
        ))
      )}
    </ScrollView>
  );
}
