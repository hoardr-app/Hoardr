import React, { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Button, Chip, Text } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import { apiErrorMessage } from '@shared/api/errors';
import { useCreateTagValue, useTagCategories, type ItemTag, type TagCategory } from '../tagsApi';

const MAX_SUGGESTIONS = 12;

type Props = {
  collectionId: string;
  value: ItemTag[];
  onChange: (tags: ItemTag[]) => void;
  onManageTags: () => void;
};

/** One picker per tag category of the collection; at most one value each. */
export function TagsField({ collectionId, value, onChange, onManageTags }: Props) {
  const theme = useTheme();
  const { t } = useTranslation('tags');
  const categories = useTagCategories(collectionId);

  const setCategoryValue = (categoryId: string, valueId: string | null) =>
    onChange([...value.filter(tag => tag.categoryId !== categoryId), ...(valueId ? [{ categoryId, valueId }] : [])]);

  return (
    <View style={{ gap: theme.spacing.md }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text variant="caption" color="secondary">
          {t('field.title')}
        </Text>
        <Pressable accessibilityRole="button" accessibilityLabel={t('field.manageA11y')} onPress={onManageTags} hitSlop={8}>
          <Text variant="caption" color="brand">
            {t('field.manage')}
          </Text>
        </Pressable>
      </View>
      {categories.data?.length === 0 ? (
        <Text variant="caption" color="secondary">
          {t('field.noCategories')}
        </Text>
      ) : null}
      {categories.data?.map(category => (
        <CategoryPicker
          key={category.id}
          collectionId={collectionId}
          category={category}
          selectedValueId={value.find(tag => tag.categoryId === category.id)?.valueId ?? null}
          onSelect={valueId => setCategoryValue(category.id, valueId)}
        />
      ))}
    </View>
  );
}

function CategoryPicker({
  collectionId,
  category,
  selectedValueId,
  onSelect,
}: {
  collectionId: string;
  category: TagCategory;
  selectedValueId: string | null;
  onSelect: (valueId: string | null) => void;
}) {
  const theme = useTheme();
  const { t } = useTranslation('tags');
  const [query, setQuery] = useState('');
  const createValue = useCreateTagValue(collectionId);
  const values = [...category.values].sort((a, b) => a.position - b.position);
  const selected = values.find(v => v.id === selectedValueId);

  if (selected) {
    return (
      <View style={{ gap: theme.spacing.xs }}>
        <Text variant="caption">{category.name}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
          <Chip label={selected.label} selected onPress={() => onSelect(null)} accessibilityHint={t('field.clearHint', { category: category.name })} />
          <Pressable accessibilityRole="button" accessibilityLabel={t('field.clearA11y', { category: category.name })} onPress={() => onSelect(null)} hitSlop={8}>
            <Text variant="caption" color="secondary">
              {t('field.clear')}
            </Text>
          </Pressable>
        </View>
      </View>
    );
  }

  const q = query.trim().toLowerCase();
  const matches = values.filter(v => v.label.toLowerCase().includes(q)).slice(0, MAX_SUGGESTIONS);
  const exact = values.some(v => v.label.toLowerCase() === q);
  const create = () =>
    createValue.mutate(
      { categoryId: category.id, label: query.trim() },
      {
        onSuccess: created => {
          setQuery('');
          onSelect(created.id);
        },
      },
    );

  return (
    <View style={{ gap: theme.spacing.xs }}>
      <Text variant="caption">{category.name}</Text>
      <TextInput
        accessibilityLabel={t('field.searchA11y', { category: category.name })}
        placeholder={
          values.length ? t('field.searchPlaceholder', { category: category.name }) : t('field.firstPlaceholder', { category: category.name })
        }
        placeholderTextColor={theme.colors.textSecondary}
        value={query}
        onChangeText={setQuery}
        onSubmitEditing={() => (matches.length === 1 ? onSelect(matches[0].id) : q && !exact ? create() : undefined)}
        returnKeyType="done"
        style={{
          borderWidth: 1,
          borderColor: theme.colors.border,
          borderRadius: theme.radii.md,
          paddingVertical: theme.spacing.sm,
          paddingHorizontal: theme.spacing.md,
          color: theme.colors.textPrimary,
          backgroundColor: theme.colors.surface,
        }}
      />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm }} accessibilityRole="radiogroup" accessibilityLabel={category.name}>
        {matches.map(v => (
          <Chip key={v.id} label={v.label} onPress={() => onSelect(v.id)} />
        ))}
      </View>
      {q && !exact ? (
        <Button
          label={t('field.addValue', { label: query.trim(), category: category.name })}
          variant="secondary"
          loading={createValue.isPending}
          onPress={create}
        />
      ) : null}
      {createValue.isError ? (
        <Text variant="caption" color="danger">
          {apiErrorMessage(createValue.error)}
        </Text>
      ) : null}
    </View>
  );
}
