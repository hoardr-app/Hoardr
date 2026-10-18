import React from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Text } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import { activeFilterCount, builtInSortLabel, type BuiltInSort, type ViewOptions } from '../itemView';
import type { TagCategory } from '../tagsApi';
import { directionLabels, type ViewOptionsSection } from './ViewOptionsSheet';

/** Dropdown-style button showing a setting's current value, e.g. "Sort: Rarity · EX first ▾". */
function DropdownButton({ label, value, active, onPress }: { label: string; value: string; active: boolean; onPress: () => void }) {
  const theme = useTheme();
  const { t } = useTranslation('collections');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('view.buttonLabel', { label, value })}
      accessibilityHint={t('view.buttonHint', { setting: label.toLowerCase() })}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 40,
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.xs,
        paddingHorizontal: theme.spacing.md,
        borderRadius: theme.radii.pill,
        borderWidth: 1,
        borderColor: active ? theme.colors.brand : theme.colors.border,
        backgroundColor: theme.colors.surface,
        opacity: pressed ? 0.85 : 1,
      })}>
      <Text variant="caption" color="secondary">
        {label}:
      </Text>
      <Text variant="caption" color={active ? 'brand' : 'primary'} style={{ fontWeight: theme.typography.weights.bold }}>
        {value}
      </Text>
      <Text variant="caption" color="secondary">
        ▾
      </Text>
    </Pressable>
  );
}

/** Always-visible controls above a collection's items: group, sort, filter. */
export function ViewToolbar({
  options,
  categories,
  onOpen,
}: {
  options: ViewOptions;
  categories: TagCategory[];
  onOpen: (section: ViewOptionsSection) => void;
}) {
  const theme = useTheme();
  const { t } = useTranslation('collections');
  const groupCategory = categories.find(c => c.id === options.groupBy);
  const sortCategory = categories.find(c => `tag:${c.id}` === options.sortBy);
  const sortField = sortCategory?.name ?? builtInSortLabel(options.sortBy as BuiltInSort);
  const filters = activeFilterCount(options);

  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm }}>
      <DropdownButton
        label={t('view.group')}
        value={groupCategory?.name ?? t('view.none')}
        active={!!groupCategory}
        onPress={() => onOpen('group')}
      />
      <DropdownButton
        label={t('view.sort')}
        value={t('view.sortValue', { field: sortField, direction: directionLabels(options.sortBy, categories)[options.sortDirection] })}
        active={options.sortBy !== 'newest' || options.sortDirection !== 'desc'}
        onPress={() => onOpen('sort')}
      />
      <DropdownButton
        label={t('view.filter')}
        value={filters ? t('view.filtersActive', { count: filters }) : t('view.all')}
        active={filters > 0}
        onPress={() => onOpen('filter')}
      />
    </View>
  );
}
