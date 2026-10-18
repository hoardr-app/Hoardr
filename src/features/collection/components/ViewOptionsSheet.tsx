import React from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Chip, Text } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import {
  BUILT_IN_SORT_LABELS,
  DEFAULT_VIEW_OPTIONS,
  tagSortKey,
  type BuiltInSort,
  type SortDirection,
  type SortKey,
  type ViewOptions,
} from '../itemView';
import type { TagCategory } from '../tagsApi';

/** "Newest first" / "Common first" etc. — direction names that make sense for the field. */
export function directionLabels(sortBy: SortKey, categories: TagCategory[]): Record<SortDirection, string> {
  if (sortBy.startsWith('tag:')) {
    const values = [...(categories.find(c => `tag:${c.id}` === sortBy)?.values ?? [])].sort((a, b) => a.position - b.position);
    return {
      asc: values.length ? `${values[0].label} first` : 'Ascending',
      desc: values.length ? `${values[values.length - 1].label} first` : 'Descending',
    };
  }
  const labels: Record<BuiltInSort, Record<SortDirection, string>> = {
    newest: { desc: 'Newest first', asc: 'Oldest first' },
    name: { asc: 'A → Z', desc: 'Z → A' },
    value: { desc: 'Highest first', asc: 'Lowest first' },
    condition: { asc: 'Best first', desc: 'Worst first' },
  };
  return labels[sortBy as BuiltInSort];
}

// Sensible starting direction when switching field: rarest/most valuable/newest first.
const DEFAULT_DIRECTION: Record<BuiltInSort, SortDirection> = { newest: 'desc', name: 'asc', value: 'desc', condition: 'asc' };

export type ViewOptionsSection = 'group' | 'sort' | 'filter';

type Props = {
  /** Which setting the sheet edits; null = closed. */
  section: ViewOptionsSection | null;
  onClose: () => void;
  categories: TagCategory[];
  options: ViewOptions;
  onChange: (options: ViewOptions) => void;
  onManageTags: () => void;
};

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const theme = useTheme();
  return (
    <View style={{ gap: theme.spacing.sm }}>
      <Text variant="body" style={{ fontWeight: theme.typography.weights.bold }} accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
}

function NoCategoriesHint() {
  return <Text color="secondary">Add tag categories like “Pokémon” or “Rarity” to this collection to group, sort and filter by them.</Text>;
}

function ChipRow({ label, children }: { label: string; children: React.ReactNode }) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm }} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {children}
    </View>
  );
}


export function ViewOptionsSheet({ section, onClose, categories, options, onChange, onManageTags }: Props) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const set = (patch: Partial<ViewOptions>) => onChange({ ...options, ...patch });

  const sortFields: { key: SortKey; label: string; direction: SortDirection }[] = [
    ...(Object.keys(BUILT_IN_SORT_LABELS) as BuiltInSort[]).map(key => ({
      key: key as SortKey,
      label: BUILT_IN_SORT_LABELS[key],
      direction: DEFAULT_DIRECTION[key],
    })),
    // Tags default to the end of the user's order first (e.g. "EX first" = rarest first).
    ...categories.map(c => ({ key: tagSortKey(c.id), label: c.name, direction: 'desc' as SortDirection })),
  ];
  const directions = directionLabels(options.sortBy, categories);

  const toggleFilter = (categoryId: string, valueId: string) => {
    const current = options.filters[categoryId] ?? [];
    const next = current.includes(valueId) ? current.filter(id => id !== valueId) : [...current, valueId];
    set({ filters: { ...options.filters, [categoryId]: next } });
  };

  return (
    <Modal visible={section !== null} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' }} onPress={onClose} accessibilityLabel="Close view options" accessibilityRole="button" />
      <View
        style={{
          maxHeight: '80%',
          backgroundColor: theme.colors.background,
          borderTopLeftRadius: theme.radii.lg,
          borderTopRightRadius: theme.radii.lg,
          paddingBottom: insets.bottom,
        }}>
        <ScrollView contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.xl }}>
          {section === 'group' ? (
          <Section title="Group by">
            <ChipRow label="Group by">
              <Chip label="None" selected={options.groupBy === null} onPress={() => set({ groupBy: null })} />
              {categories.map(c => (
                <Chip key={c.id} label={c.name} selected={options.groupBy === c.id} onPress={() => set({ groupBy: c.id })} />
              ))}
            </ChipRow>
            {categories.length ? null : <NoCategoriesHint />}
          </Section>
          ) : null}

          {section === 'sort' ? (
          <Section title="Sort by">
            <ChipRow label="Sort by">
              {sortFields.map(f => (
                <Chip
                  key={f.key}
                  label={f.label}
                  selected={options.sortBy === f.key}
                  onPress={() => set({ sortBy: f.key, sortDirection: options.sortBy === f.key ? options.sortDirection : f.direction })}
                />
              ))}
            </ChipRow>
            <ChipRow label="Sort direction">
              {(['asc', 'desc'] as const).map(d => (
                <Chip key={d} label={directions[d]} selected={options.sortDirection === d} onPress={() => set({ sortDirection: d })} />
              ))}
            </ChipRow>
          </Section>
          ) : null}

          {section === 'filter' ? (
          categories.length ? (
            <Section title="Filter">
              {categories.map(c =>
                c.values.length ? (
                  <View key={c.id} style={{ gap: theme.spacing.xs }}>
                    <Text variant="caption" color="secondary">
                      {c.name}
                    </Text>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm }}>
                      {[...c.values]
                        .sort((a, b) => a.position - b.position)
                        .map(v => (
                          <Chip
                            key={v.id}
                            label={v.label}
                            accessibilityRole="checkbox"
                            accessibilityLabel={`${c.name}: ${v.label}`}
                            selected={(options.filters[c.id] ?? []).includes(v.id)}
                            onPress={() => toggleFilter(c.id, v.id)}
                          />
                        ))}
                    </View>
                  </View>
                ) : null,
              )}
            </Section>
          ) : (
            <Section title="Filter">
              <NoCategoriesHint />
            </Section>
          )
          ) : null}

          <View style={{ flexDirection: 'row', gap: theme.spacing.md }}>
            <View style={{ flex: 1 }}>
              <Button
                label="Reset"
                variant="secondary"
                onPress={() =>
                  set(
                    section === 'group'
                      ? { groupBy: DEFAULT_VIEW_OPTIONS.groupBy }
                      : section === 'sort'
                        ? { sortBy: DEFAULT_VIEW_OPTIONS.sortBy, sortDirection: DEFAULT_VIEW_OPTIONS.sortDirection }
                        : { filters: {} },
                  )
                }
              />
            </View>
            <View style={{ flex: 1 }}>
              <Button label="Done" onPress={onClose} />
            </View>
          </View>
          {categories.length === 0 ? (
            <Button
              label="Set up tags"
              variant="secondary"
              onPress={() => {
                onClose();
                onManageTags();
              }}
            />
          ) : null}
        </ScrollView>
      </View>
    </Modal>
  );
}
