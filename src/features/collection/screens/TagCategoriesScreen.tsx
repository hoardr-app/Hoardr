import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, TextInput, View } from 'react-native';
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
  a11yName,
  variant = 'body',
  onSave,
}: {
  text: string;
  a11yName: string;
  variant?: 'body' | 'title';
  onSave: (next: string) => void;
}) {
  const theme = useTheme();
  const [draft, setDraft] = useState<string | null>(null);

  if (draft === null) {
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={`Rename ${a11yName} ${text}`} onPress={() => setDraft(text)} hitSlop={theme.spacing.xs}>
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
      accessibilityLabel={`New name for ${a11yName} ${text}`}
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
  const renameCategory = useRenameTagCategory(collectionId);
  const deleteCategory = useDeleteTagCategory(collectionId);
  const createValue = useCreateTagValue(collectionId);
  const renameValue = useRenameTagValue(collectionId);
  const deleteValue = useDeleteTagValue(collectionId);
  const reorder = useReorderTagValues(collectionId);

  const values = [...category.values].sort((a, b) => a.position - b.position);
  const firstError = [renameCategory, deleteCategory, renameValue, deleteValue, reorder].find(m => m.isError)?.error;

  const confirmDeleteCategory = () =>
    Alert.alert(`Delete “${category.name}”?`, 'Its values are removed from every item in this collection.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => deleteCategory.mutate(category.id) },
    ]);

  const confirmDeleteValue = (value: TagValue) =>
    Alert.alert(`Delete “${value.label}”?`, `Items tagged “${value.label}” will no longer have a ${category.name}.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => deleteValue.mutate({ categoryId: category.id, valueId: value.id }) },
    ]);

  return (
    <Card style={{ gap: theme.spacing.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md }}>
        <View style={{ flex: 1 }}>
          <EditableLabel
            text={category.name}
            a11yName="category"
            variant="title"
            onSave={name => renameCategory.mutate({ categoryId: category.id, name })}
          />
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={`Delete category ${category.name}`} onPress={confirmDeleteCategory} hitSlop={theme.spacing.sm}>
          <Text color="danger">Delete</Text>
        </Pressable>
      </View>

      {values.length > 1 ? (
        <Text variant="caption" color="secondary">
          Drag ≡ to set the order — sorting by {category.name} follows it (top first).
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
                a11yName={`${category.name} value`}
                onSave={label => renameValue.mutate({ categoryId: category.id, valueId: value.id, label })}
              />
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Delete ${value.label}`}
              onPress={() => confirmDeleteValue(value)}
              hitSlop={theme.spacing.sm}
              style={{ paddingHorizontal: theme.spacing.sm }}>
              <Text color="secondary">✕</Text>
            </Pressable>
          </View>
        )}
      />

      <AddField
        label={`Add a ${category.name} value`}
        placeholder={values.length ? `e.g. ${values[values.length - 1].label}` : 'e.g. Rare'}
        buttonLabel="Add"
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
  const { collectionId } = route.params;
  const categories = useTagCategories(collectionId);
  const createCategory = useCreateTagCategory(collectionId);
  const [dragging, setDragging] = useState(false);

  if (categories.isError) {
    return <ErrorState message={apiErrorMessage(categories.error)} onRetry={() => void categories.refetch()} />;
  }

  return (
    <ScrollView scrollEnabled={!dragging} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.lg }}>
      <Text color="secondary">
        Tag categories describe items in this collection — e.g. “Pokémon” or “Rarity”. Each item gets one value per category, and you
        can group, sort, and filter by them.
      </Text>

      <AddField
        label="New category"
        placeholder="e.g. Rarity"
        buttonLabel="Add"
        pending={createCategory.isPending}
        error={createCategory.isError ? apiErrorMessage(createCategory.error) : null}
        onAdd={(name, clear) => createCategory.mutate(name, { onSuccess: clear })}
      />

      {categories.isPending ? (
        <Skeleton height={160} radius={theme.radii.lg} />
      ) : categories.data.length === 0 ? (
        <EmptyState title="No categories yet" message="Add one above, then give it values." />
      ) : (
        categories.data.map(category => (
          <CategoryCard key={category.id} collectionId={collectionId} category={category} onDragActiveChange={setDragging} />
        ))
      )}
    </ScrollView>
  );
}
