import React from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import { BUILT_IN_SORT_LABELS, activeFilterCount, type BuiltInSort, type ViewOptions } from '../itemView';
import type { TagCategory } from '../tagsApi';
import { directionLabels, type ViewOptionsSection } from './ViewOptionsSheet';

/** Dropdown-style button showing a setting's current value, e.g. "Sort: Rarity · EX first ▾". */
function DropdownButton({ label, value, active, onPress }: { label: string; value: string; active: boolean; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value}`}
      accessibilityHint={`Change ${label.toLowerCase()}`}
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
  const groupCategory = categories.find(c => c.id === options.groupBy);
  const sortCategory = categories.find(c => `tag:${c.id}` === options.sortBy);
  const sortField = sortCategory?.name ?? BUILT_IN_SORT_LABELS[options.sortBy as BuiltInSort];
  const filters = activeFilterCount(options);

  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm }}>
      <DropdownButton label="Group" value={groupCategory?.name ?? 'None'} active={!!groupCategory} onPress={() => onOpen('group')} />
      <DropdownButton
        label="Sort"
        value={`${sortField} · ${directionLabels(options.sortBy, categories)[options.sortDirection]}`}
        active={options.sortBy !== 'newest' || options.sortDirection !== 'desc'}
        onPress={() => onOpen('sort')}
      />
      <DropdownButton label="Filter" value={filters ? `${filters} active` : 'All'} active={filters > 0} onPress={() => onOpen('filter')} />
    </View>
  );
}
